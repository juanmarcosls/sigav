import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { prisma } from '../../config/prisma'
import { editarMovimiento, eliminarMovimiento } from './movimiento.service'
import { CategoriaGasto } from '@prisma/client'

export async function stockRoutes(app: FastifyInstance) {
  const auth = { onRequest: [app.authenticate] }

  // ── GET /api/stock — stock actual de todos los insumos ────────
  app.get('/', auth, async (request, reply) => {
    const { organizacionId } = request.user as any

    const stocks = await prisma.stockActual.findMany({
      where: { deposito: { organizacionId } },
      include: {
        insumo:  { select: { nombre: true, categoria: true, unidad: true } },
        deposito: { select: { nombre: true, tipo: true } },
      },
      orderBy: [
        { insumo: { categoria: 'asc' } },
        { insumo: { nombre: 'asc' } },
      ],
    })

    // Agrupar por insumo sumando todos los depósitos
    const agrupado = stocks.reduce((acc, s) => {
      const key = s.insumoId
      if (!acc[key]) {
        acc[key] = {
          insumoId:  s.insumoId,
          nombre:    s.insumo.nombre,
          categoria: s.insumo.categoria,
          unidad:    s.insumo.unidad,
          total:     0,
          depositos: [],
        }
      }
      acc[key].total += s.cantidad
      acc[key].depositos.push({
        nombre:   s.deposito.nombre,
        tipo:     s.deposito.tipo,
        cantidad: s.cantidad,
      })
      return acc
    }, {} as Record<string, any>)

    return reply.send(Object.values(agrupado))
  })

  // ── GET /api/stock/alertas — insumos con stock bajo ───────────
  // Regla simple: menos de 10% del último ingreso registrado
  app.get('/alertas', auth, async (request, reply) => {
    const { organizacionId } = request.user as any

    const stocks = await prisma.stockActual.findMany({
      where: {
        deposito: { organizacionId },
        cantidad: { lte: 100 },          // Umbral fijo por ahora — configurable en el futuro
      },
      include: {
        insumo:  { select: { nombre: true, unidad: true } },
        deposito: { select: { nombre: true } },
      },
    })

    return reply.send(
      stocks.map(s => ({
        insumo:    s.insumo.nombre,
        cantidad:  s.cantidad,
        unidad:    s.insumo.unidad,
        deposito:  s.deposito.nombre,
        severidad: s.cantidad <= 20 ? 'critico' : 'bajo',
      }))
    )
  })

  // ── POST /api/stock/ingreso — registrar compra manual ─────────
  const ingresoSchema = z.object({
    insumoId:   z.string(),
    depositoId: z.string(),
    cantidad:   z.number().positive(),
    precioUsd:  z.number().positive().optional(),
    precioArs:  z.number().positive().optional(),
    proveedor:  z.string().optional(),
    remito:     z.string().optional(),
  })

  app.post('/ingreso', auth, async (request, reply) => {
    const body = ingresoSchema.safeParse(request.body)
    if (!body.success) {
      return reply.code(400).send({ error: 'Datos inválidos', detalle: body.error.flatten() })
    }

    const { usuarioId, organizacionId } = request.user as any
    const { insumoId, depositoId, cantidad, precioUsd, precioArs } = body.data

    await prisma.$transaction(async (tx) => {
      // Registrar movimiento
      await tx.movimientoStock.create({
        data: {
          tipo:                'INGRESO',
          cantidad,
          insumoId,
          depositoId,
          usuarioId,
          precioUnitarioUsd:   precioUsd,
          precioUnitarioArs:   precioArs,
        },
      })

      // Actualizar stock actual
      await tx.stockActual.upsert({
        where:  { insumoId_depositoId: { insumoId, depositoId } },
        update: { cantidad: { increment: cantidad }, costoUsd: precioUsd, costoArs: precioArs },
        create: { insumoId, depositoId, cantidad, costoUsd: precioUsd, costoArs: precioArs },
      })
    })

    return reply.code(201).send({ ok: true, mensaje: 'Ingreso registrado correctamente' })
  })

  // ── POST /api/stock/egreso — registrar egreso manual (desde dashboard) ─
  const egresoSchema = z.object({
    insumoId:      z.string(),
    depositoId:    z.string(),
    loteId:        z.string().optional(),
    cantidad:      z.number().positive(),
    observaciones: z.string().optional(),
  })

  app.post('/egreso', auth, async (request, reply) => {
    const body = egresoSchema.safeParse(request.body)
    if (!body.success) {
      return reply.code(400).send({ error: 'Datos inválidos', detalle: body.error.flatten() })
    }

    const { usuarioId, organizacionId } = request.user as any
    const { insumoId, depositoId, loteId, cantidad, observaciones } = body.data

    // Verificar stock suficiente
    const stockActual = await prisma.stockActual.findUnique({
      where: { insumoId_depositoId: { insumoId, depositoId } },
    })
    if (!stockActual || stockActual.cantidad < cantidad) {
      return reply.code(400).send({
        error: `Stock insuficiente. Disponible: ${stockActual?.cantidad ?? 0}`,
      })
    }

    // Buscar campaña activa del lote, si se indicó uno
    const campana = loteId
      ? await prisma.campana.findFirst({ where: { loteId, fechaFin: null } })
      : null

    // Cotización y cálculo de costo, igual que en el worker de audio
    const { obtenerCotizacionDolar } = await import('../cotizacion/cotizacion.service')
    const { promedio: cotizacionDolar } = await obtenerCotizacionDolar()
    const precioUnitarioUsd = stockActual.costoUsd ?? (stockActual.costoArs ? stockActual.costoArs / cotizacionDolar : 0)
    const montoUsd = Math.round(precioUnitarioUsd * cantidad * 100) / 100
    const montoArs = Math.round(montoUsd * cotizacionDolar * 100) / 100

    await prisma.$transaction(async (tx) => {
      const movimiento = await tx.movimientoStock.create({
        data: {
          tipo:              'EGRESO',
          cantidad,
          insumoId,
          depositoId,
          loteId,
          campanaId:         campana?.id,
          usuarioId,
          observaciones:     observaciones ?? 'Carga manual desde dashboard',
          precioUnitarioUsd,
          cotizacionUsd:     cotizacionDolar,
        },
      })

      await tx.stockActual.update({
        where: { insumoId_depositoId: { insumoId, depositoId } },
        data:  { cantidad: { decrement: cantidad } },
      })

      if (campana) {
        const insumo = await tx.insumo.findUnique({ where: { id: insumoId } })
        await tx.costoLote.create({
          data: {
            campanaId:      campana.id,
            movimientoId:   movimiento.id,
            categoriaGasto: mapearCategoriaInsumo(insumo?.categoria ?? 'OTRO'),
            descripcion:    observaciones || `Egreso manual de ${insumo?.nombre ?? 'insumo'}`,
            montoUsd,
            montoArs,
          },
        })
      }
    })

    return reply.code(201).send({ ok: true, mensaje: 'Egreso registrado correctamente' })
  })

  // ── GET /api/stock/movimientos — historial con filtros y búsqueda ─
  app.get('/movimientos', auth, async (request, reply) => {
    const { organizacionId } = request.user as any
    const {
      page = 1, limit = 30,
      tipo, insumoId, loteId,
      desde, hasta, busqueda,
    } = request.query as any

    const where: any = { deposito: { organizacionId } }

    if (tipo)     where.tipo     = tipo
    if (insumoId) where.insumoId = insumoId
    if (loteId)   where.loteId   = loteId

    // Rango de fechas (sobre fechaRegistro)
    if (desde || hasta) {
      where.fechaRegistro = {}
      if (desde) where.fechaRegistro.gte = new Date(desde)
      if (hasta) {
        // Incluir todo el día "hasta" — le sumamos 23:59:59
        const fin = new Date(hasta)
        fin.setHours(23, 59, 59, 999)
        where.fechaRegistro.lte = fin
      }
    }

    // Búsqueda de texto libre: nombre de insumo, lote, usuario u observaciones
    if (busqueda && String(busqueda).trim().length > 0) {
      const texto = String(busqueda).trim()
      where.OR = [
        { observaciones: { contains: texto, mode: 'insensitive' } },
        { insumo:  { nombre: { contains: texto, mode: 'insensitive' } } },
        { lote:    { nombre: { contains: texto, mode: 'insensitive' } } },
        { usuario: { nombre: { contains: texto, mode: 'insensitive' } } },
      ]
    }

    const [movimientos, total] = await prisma.$transaction([
      prisma.movimientoStock.findMany({
        where,
        include: {
          insumo:   { select: { nombre: true, unidad: true, categoria: true } },
          deposito: { select: { nombre: true } },
          lote:     { select: { nombre: true } },
          usuario:  { select: { nombre: true } },
        },
        orderBy: { fechaRegistro: 'desc' },
        skip:    (page - 1) * limit,
        take:    Number(limit),
      }),
      prisma.movimientoStock.count({ where }),
    ])

    return reply.send({
      data:  movimientos,
      total,
      page:  Number(page),
      pages: Math.ceil(total / limit),
    })
  })

  // ── GET /api/stock/movimientos/filtros — opciones para los selects ─
  // Devuelve la lista de insumos y lotes disponibles, para poblar los
  // dropdowns de filtro sin tener que llamar a otros endpoints.
  app.get('/movimientos/filtros', auth, async (request, reply) => {
    const { organizacionId } = request.user as any

    const [insumos, lotes, depositos] = await prisma.$transaction([
      prisma.insumo.findMany({
        where:   { organizacionId },
        select:  { id: true, nombre: true, unidad: true },
        orderBy: { nombre: 'asc' },
      }),
      prisma.lote.findMany({
        where:   { campo: { organizacionId } },
        select:  { id: true, nombre: true },
        orderBy: { nombre: 'asc' },
      }),
      prisma.deposito.findMany({
        where:   { organizacionId },
        select:  { id: true, nombre: true },
        orderBy: { nombre: 'asc' },
      }),
    ])

    return reply.send({ insumos, lotes, depositos })
  })

  // ── PATCH /api/stock/movimientos/:id — corregir un movimiento ───
  const editarSchema = z.object({
    cantidad:      z.number().positive().optional(),
    observaciones: z.string().nullable().optional(),
    fechaLabor:    z.string().nullable().optional(), // ISO date string
  })

  app.patch<{ Params: { id: string } }>('/movimientos/:id', auth, async (request, reply) => {
    const { id } = request.params
    const { organizacionId } = request.user as any

    const body = editarSchema.safeParse(request.body)
    if (!body.success) {
      return reply.code(400).send({ error: 'Datos inválidos', detalle: body.error.flatten().fieldErrors })
    }

    try {
      const actualizado = await editarMovimiento(id, organizacionId, {
        cantidad:      body.data.cantidad,
        observaciones: body.data.observaciones,
        fechaLabor:    body.data.fechaLabor
          ? new Date(body.data.fechaLabor)
          : (body.data.fechaLabor as null | undefined),
      })
      return reply.send(actualizado)
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : 'No se pudo editar el movimiento'
      return reply.code(400).send({ error: mensaje })
    }
  })

  // ── DELETE /api/stock/movimientos/:id — eliminar y revertir efectos ─
  app.delete<{ Params: { id: string } }>('/movimientos/:id', auth, async (request, reply) => {
    const { id } = request.params
    const { organizacionId } = request.user as any

    try {
      await eliminarMovimiento(id, organizacionId)
      return reply.send({ ok: true, mensaje: 'Movimiento eliminado y stock actualizado' })
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : 'No se pudo eliminar el movimiento'
      return reply.code(400).send({ error: mensaje })
    }
  })
}

// ── Helper compartido con audio.worker.ts ──────────────────────────
function mapearCategoriaInsumo(categoriaInsumo: string): CategoriaGasto {
  const mapa: Record<string, CategoriaGasto> = {
    'COMBUSTIBLE':              'COMBUSTIBLE',
    'AGROQUIMICO_HERBICIDA':    'PROTECCION_CULTIVO',
    'AGROQUIMICO_INSECTICIDA':  'PROTECCION_CULTIVO',
    'AGROQUIMICO_FUNGICIDA':    'PROTECCION_CULTIVO',
    'FERTILIZANTE':             'FERTILIZACION',
    'SEMILLA':                  'SEMILLA',
  }
  return mapa[categoriaInsumo] ?? 'OTRO'
}
