// backend/src/modules/hacienda/hacienda.routes.ts
//
// Stock de Hacienda (Rodeo): saldo por categoria (Toros, Vacas,
// Vaquillonas, Novillos, Novillitos, Terneros, Terneras) que se arma
// solo a partir de los movimientos (Nacimiento, Compra, Venta,
// Consumo, Muerte). A diferencia de Insumos/Granos, no cuelga de un
// deposito -- es el rodeo de todo el establecimiento.

import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { prisma } from '../../config/prisma'
import { CategoriaHacienda, TipoMovimientoHacienda } from '@prisma/client'
import { requiereRol, ROLES_TODOS_MENOS_CONTABLE } from '../../utils/permisos'

const movimientoSchema = z.object({
  categoria:      z.nativeEnum(CategoriaHacienda),
  tipo:           z.nativeEnum(TipoMovimientoHacienda),
  cantidad:       z.number().int().positive(),
  pesoPromedioKg: z.number().positive().optional(),
  documento:      z.string().optional(),
  observaciones:  z.string().optional(),
  fechaLabor:     z.string().optional(),
})

const precioSchema = z.object({
  pesoPromedioKg:   z.number().positive().nullable().optional(),
  precioReferUsdKg: z.number().positive().nullable().optional(),
})

export async function haciendaRoutes(app: FastifyInstance) {
  // Ver stock/movimientos: todos los roles, es dato operativo
  // (cuantas cabezas hay), no info financiera de detalle.
  const verAuth = { onRequest: [app.authenticate] }

  // Registrar un movimiento: todos menos CONTABLE.
  const registrarAuth = { onRequest: [app.authenticate, requiereRol(...ROLES_TODOS_MENOS_CONTABLE)] }

  // ── GET /api/hacienda/stock ──────────────────────────────────────
  app.get('/stock', verAuth, async (request, reply) => {
    const { organizacionId } = request.user as any

    const stocks = await prisma.stockHacienda.findMany({
      where: { organizacionId },
      orderBy: { categoria: 'asc' },
    })

    return reply.send(stocks.map(s => {
      const kgTotales = s.pesoPromedioKg ? s.cantidad * s.pesoPromedioKg : null
      const valorTotalUsd = kgTotales && s.precioReferUsdKg ? kgTotales * s.precioReferUsdKg : null
      return {
        categoria:        s.categoria,
        cantidad:         s.cantidad,
        pesoPromedioKg:   s.pesoPromedioKg,
        precioReferUsdKg: s.precioReferUsdKg,
        kgTotales:        kgTotales ? Math.round(kgTotales * 10) / 10 : null,
        valorTotalUsd:    valorTotalUsd ? Math.round(valorTotalUsd * 100) / 100 : null,
      }
    }))
  })

  // ── GET /api/hacienda/movimientos?categoria= ────────────────────
  app.get('/movimientos', verAuth, async (request, reply) => {
    const { organizacionId } = request.user as any
    const { categoria } = request.query as { categoria?: string }

    const where: any = { organizacionId }
    if (categoria) where.categoria = categoria

    const movimientos = await prisma.movimientoHacienda.findMany({
      where,
      include: { usuario: { select: { nombre: true } } },
      orderBy: { fechaRegistro: 'desc' },
      take: 100,
    })

    return reply.send(movimientos.map(m => ({
      id:             m.id,
      categoria:      m.categoria,
      tipo:           m.tipo,
      cantidad:       m.cantidad,
      pesoPromedioKg: m.pesoPromedioKg,
      documento:      m.documento,
      observaciones:  m.observaciones,
      usuario:        m.usuario.nombre,
      fechaRegistro:  m.fechaRegistro,
      fechaLabor:     m.fechaLabor,
    })))
  })

  // ── POST /api/hacienda/movimiento — registrar un movimiento ─────
  app.post('/movimiento', registrarAuth, async (request, reply) => {
    const { usuarioId, organizacionId } = request.user as any

    const body = movimientoSchema.safeParse(request.body)
    if (!body.success) return reply.code(400).send({ error: 'Datos inválidos', detalle: body.error.flatten() })

    const { categoria, tipo, cantidad, pesoPromedioKg, documento, observaciones, fechaLabor } = body.data

    const esSalida = tipo === 'VENTA' || tipo === 'CONSUMO' || tipo === 'MUERTE'

    if (esSalida) {
      const stockActual = await prisma.stockHacienda.findUnique({
        where: { organizacionId_categoria: { organizacionId, categoria } },
      })
      const disponible = stockActual?.cantidad ?? 0
      if (disponible < cantidad) {
        return reply.code(400).send({
          error: `No hay suficientes cabezas de ${categoria.toLowerCase()}. Disponible: ${disponible}, se pidió sacar ${cantidad}.`,
        })
      }
    }

    const incremento = esSalida ? -cantidad : cantidad

    await prisma.$transaction(async (tx) => {
      await tx.movimientoHacienda.create({
        data: {
          organizacionId, categoria, tipo, cantidad, pesoPromedioKg, documento, observaciones,
          usuarioId,
          fechaLabor: fechaLabor ? new Date(fechaLabor) : new Date(),
        },
      })

      await tx.stockHacienda.upsert({
        where:  { organizacionId_categoria: { organizacionId, categoria } },
        update: {
          cantidad: { increment: incremento },
          ...(pesoPromedioKg !== undefined && !esSalida && { pesoPromedioKg }),
        },
        create: {
          organizacionId, categoria,
          cantidad: incremento < 0 ? 0 : incremento,
          pesoPromedioKg,
        },
      })
    })

    const etiquetas: Record<string, string> = {
      NACIMIENTO: 'Nacieron', COMPRA: 'Ingresaron (compra)',
      VENTA: 'Salieron (venta)', CONSUMO: 'Salieron (consumo)', MUERTE: 'Se registraron muertes de',
    }
    return reply.code(201).send({
      ok: true,
      mensaje: `✅ ${etiquetas[tipo]} ${cantidad} cabeza(s) de ${categoria.toLowerCase()}.`,
    })
  })

  // ── PATCH /api/hacienda/stock/:categoria — editar peso/precio ref ─
  app.patch<{ Params: { categoria: string } }>('/stock/:categoria', registrarAuth, async (request, reply) => {
    const { organizacionId } = request.user as any
    const { categoria } = request.params

    const body = precioSchema.safeParse(request.body)
    if (!body.success) return reply.code(400).send({ error: 'Datos inválidos' })

    const actualizado = await prisma.stockHacienda.upsert({
      where:  { organizacionId_categoria: { organizacionId, categoria: categoria as CategoriaHacienda } },
      update: { ...body.data },
      create: { organizacionId, categoria: categoria as CategoriaHacienda, cantidad: 0, ...body.data },
    })

    return reply.send(actualizado)
  })
}