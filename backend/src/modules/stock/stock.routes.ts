import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { prisma } from '../../config/prisma'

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

  // ── GET /api/stock/movimientos — historial completo ───────────
  app.get('/movimientos', auth, async (request, reply) => {
    const { organizacionId }                     = request.user as any
    const { page = 1, limit = 30, tipo, insumoId } = request.query as any

    const where: any = { deposito: { organizacionId } }
    if (tipo)     where.tipo     = tipo
    if (insumoId) where.insumoId = insumoId

    const [movimientos, total] = await prisma.$transaction([
      prisma.movimientoStock.findMany({
        where,
        include: {
          insumo:   { select: { nombre: true, unidad: true } },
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
}
