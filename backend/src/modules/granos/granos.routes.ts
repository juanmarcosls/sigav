// backend/src/modules/granos/granos.routes.ts
//
// Stock de Granos: cada cultivo tiene un saldo por deposito/silo que
// se arma solo a partir de los movimientos (Ingreso Cosecha, Salida
// Venta, Salida Consumo) -- mismo patron que MovimientoStock/StockActual
// para insumos, pero pensado para toneladas de grano en silo/acopio.

import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { prisma } from '../../config/prisma'
import { TipoCultivo, TipoMovimientoGrano } from '@prisma/client'
import { requiereRol, ROLES_TODOS_MENOS_CONTABLE } from '../../utils/permisos'

const movimientoSchema = z.object({
  cultivo:       z.nativeEnum(TipoCultivo),
  depositoId:    z.string(),
  tipo:          z.nativeEnum(TipoMovimientoGrano),
  toneladas:     z.number().positive(),
  humedad:       z.number().min(0).max(100).optional(),
  documento:     z.string().optional(),
  observaciones: z.string().optional(),
  fechaLabor:    z.string().optional(),
})

const querySchema = z.object({
  cultivo:    z.nativeEnum(TipoCultivo).optional(),
  depositoId: z.string().optional(),
})

export async function granosRoutes(app: FastifyInstance) {
  // Ver stock/movimientos de granos: todos los roles (es dato
  // operativo, como el stock de insumos -- no es info financiera
  // de detalle como Campañas/Costos).
  const verAuth = { onRequest: [app.authenticate] }

  // Registrar un movimiento: todos menos CONTABLE, igual que el
  // resto de la carga operativa (por voz o manual).
  const registrarAuth = { onRequest: [app.authenticate, requiereRol(...ROLES_TODOS_MENOS_CONTABLE)] }

  // ── GET /api/granos/stock?cultivo=&depositoId= ──────────────────
  app.get('/stock', verAuth, async (request, reply) => {
    const { organizacionId } = request.user as any
    const parsed = querySchema.safeParse(request.query)
    if (!parsed.success) return reply.code(400).send({ error: 'Parámetros inválidos' })
    const { cultivo, depositoId } = parsed.data

    const where: any = { deposito: { organizacionId } }
    if (cultivo)    where.cultivo = cultivo
    if (depositoId) where.depositoId = depositoId

    const stocks = await prisma.stockGrano.findMany({
      where,
      include: { deposito: { select: { id: true, nombre: true, tipo: true } } },
      orderBy: [{ cultivo: 'asc' }],
    })

    return reply.send(stocks.map(s => ({
      cultivo:        s.cultivo,
      deposito:       s.deposito.nombre,
      depositoId:     s.depositoId,
      tipoDeposito:   s.deposito.tipo,
      toneladas:      Math.round(s.toneladas * 100) / 100,
      precioReferUsd: s.precioReferUsd,
      precioReferArs: s.precioReferArs,
      valorTotalUsd:  s.precioReferUsd ? Math.round(s.toneladas * s.precioReferUsd * 100) / 100 : null,
      valorTotalArs:  s.precioReferArs ? Math.round(s.toneladas * s.precioReferArs * 100) / 100 : null,
    })))
  })

  // ── GET /api/granos/movimientos?cultivo=&depositoId= ────────────
  app.get('/movimientos', verAuth, async (request, reply) => {
    const { organizacionId } = request.user as any
    const parsed = querySchema.safeParse(request.query)
    if (!parsed.success) return reply.code(400).send({ error: 'Parámetros inválidos' })
    const { cultivo, depositoId } = parsed.data

    const where: any = { deposito: { organizacionId } }
    if (cultivo)    where.cultivo = cultivo
    if (depositoId) where.depositoId = depositoId

    const movimientos = await prisma.movimientoGrano.findMany({
      where,
      include: {
        deposito: { select: { nombre: true } },
        usuario:  { select: { nombre: true } },
      },
      orderBy: { fechaRegistro: 'desc' },
      take: 100,
    })

    return reply.send(movimientos.map(m => ({
      id:            m.id,
      cultivo:       m.cultivo,
      deposito:      m.deposito.nombre,
      tipo:          m.tipo,
      toneladas:     m.toneladas,
      humedad:       m.humedad,
      documento:     m.documento,
      observaciones: m.observaciones,
      usuario:       m.usuario.nombre,
      fechaRegistro: m.fechaRegistro,
      fechaLabor:    m.fechaLabor,
    })))
  })

  // ── POST /api/granos/movimiento — registrar un movimiento nuevo ─
  app.post('/movimiento', registrarAuth, async (request, reply) => {
    const { usuarioId, organizacionId } = request.user as any

    const body = movimientoSchema.safeParse(request.body)
    if (!body.success) return reply.code(400).send({ error: 'Datos inválidos', detalle: body.error.flatten() })

    const { cultivo, depositoId, tipo, toneladas, humedad, documento, observaciones, fechaLabor } = body.data

    const deposito = await prisma.deposito.findFirst({ where: { id: depositoId, organizacionId } })
    if (!deposito) return reply.code(400).send({ error: 'El depósito/silo seleccionado no es válido' })

    // Las salidas (venta/consumo) no pueden dejar el stock en negativo
    if (tipo !== 'INGRESO_COSECHA') {
      const stockActual = await prisma.stockGrano.findUnique({
        where: { cultivo_depositoId: { cultivo, depositoId } },
      })
      const disponible = stockActual?.toneladas ?? 0
      if (disponible < toneladas) {
        return reply.code(400).send({
          error: `Stock insuficiente de ${cultivo.toLowerCase()} en ${deposito.nombre}. Disponible: ${disponible} tn.`,
        })
      }
    }

    const incremento = tipo === 'INGRESO_COSECHA' ? toneladas : -toneladas

    await prisma.$transaction(async (tx) => {
      await tx.movimientoGrano.create({
        data: {
          cultivo, depositoId, tipo, toneladas, humedad, documento, observaciones,
          usuarioId,
          fechaLabor: fechaLabor ? new Date(fechaLabor) : new Date(),
        },
      })

      await tx.stockGrano.upsert({
        where:  { cultivo_depositoId: { cultivo, depositoId } },
        update: { toneladas: { increment: incremento } },
        create: { cultivo, depositoId, toneladas: incremento < 0 ? 0 : incremento },
      })
    })

    const verbo = tipo === 'INGRESO_COSECHA' ? 'Ingresaron' : tipo === 'SALIDA_VENTA' ? 'Salieron (venta)' : 'Salieron (consumo)'
    return reply.code(201).send({
      ok: true,
      mensaje: `✅ ${verbo} ${toneladas} tn de ${cultivo.toLowerCase()} en ${deposito.nombre}.`,
    })
  })

  // ── PATCH /api/granos/stock/:cultivo/:depositoId — cargar precio
  // de referencia para valorizar el stock (análogo al precio de
  // insumo en un ingreso, pero acá se carga aparte porque el precio
  // de un grano cambia con el mercado, no con cada movimiento) ────
  const precioSchema = z.object({
    precioReferUsd: z.number().positive().nullable().optional(),
    precioReferArs: z.number().positive().nullable().optional(),
  })

  app.patch<{ Params: { cultivo: string; depositoId: string } }>(
    '/stock/:cultivo/:depositoId',
    registrarAuth,
    async (request, reply) => {
      const { organizacionId } = request.user as any
      const { cultivo, depositoId } = request.params

      const body = precioSchema.safeParse(request.body)
      if (!body.success) return reply.code(400).send({ error: 'Datos inválidos' })

      const deposito = await prisma.deposito.findFirst({ where: { id: depositoId, organizacionId } })
      if (!deposito) return reply.code(404).send({ error: 'Depósito no encontrado' })

      const actualizado = await prisma.stockGrano.upsert({
        where:  { cultivo_depositoId: { cultivo: cultivo as TipoCultivo, depositoId } },
        update: { ...body.data },
        create: { cultivo: cultivo as TipoCultivo, depositoId, toneladas: 0, ...body.data },
      })

      return reply.send(actualizado)
    }
  )
}