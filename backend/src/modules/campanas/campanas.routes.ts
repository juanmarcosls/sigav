// backend/src/modules/campanas/campanas.routes.ts
// Registrar en server.ts, junto a las demás rutas:
//   import { campanasRoutes } from './modules/campanas/campanas.routes'
//   await app.register(campanasRoutes, { prefix: '/api/campanas' })
import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { prisma } from '../../config/prisma'
import { TipoCultivo } from '@prisma/client'

const querySchema = z.object({
  estado: z.enum(['activa', 'finalizada']).optional(),
  loteId: z.string().optional(),
})

const patchSchema = z.object({
  nombre:      z.string().min(1).optional(),
  cultivo:     z.nativeEnum(TipoCultivo).optional(),
  presupuesto: z.number().positive().nullable().optional(),
  fechaFin:    z.string().nullable().optional(),
})

export async function campanasRoutes(app: FastifyInstance) {
  const auth = { onRequest: [app.authenticate] }

  // ── GET /api/campanas?estado=activa|finalizada&loteId= ─────────
  app.get('/', auth, async (request, reply) => {
    const { organizacionId } = request.user as any
    const parsed = querySchema.safeParse(request.query)
    if (!parsed.success) return reply.code(400).send({ error: 'Parámetros inválidos' })
    const { estado, loteId } = parsed.data

    const where: any = { lote: { campo: { organizacionId } } }
    if (loteId) where.loteId = loteId
    if (estado === 'activa')     where.fechaFin = null
    if (estado === 'finalizada') where.fechaFin = { not: null }

    const campanas = await prisma.campana.findMany({
      where,
      include: {
        lote: { select: { id: true, nombre: true, hectareas: true } },
        _count: { select: { costos: true } },
      },
      orderBy: { fechaInicio: 'desc' },
    })

    return reply.send(campanas)
  })

  // ── GET /api/campanas/:id — detalle con costos asociados ────────
  app.get('/:id', auth, async (request, reply) => {
    const { organizacionId } = request.user as any
    const { id } = request.params as { id: string }

    const campana = await prisma.campana.findFirst({
      where: { id, lote: { campo: { organizacionId } } },
      include: {
        lote: true,
        costos: { orderBy: { fechaRegistro: 'desc' } },
      },
    })

    if (!campana) return reply.code(404).send({ error: 'Campaña no encontrada' })
    return reply.send(campana)
  })

  // ── PATCH /api/campanas/:id — editar cultivo real, presupuesto,
  // nombre o cerrar la campaña (fechaFin) ─────────────────────────
  app.patch('/:id', auth, async (request, reply) => {
    const { organizacionId } = request.user as any
    const { id } = request.params as { id: string }

    const body = patchSchema.safeParse(request.body)
    if (!body.success) return reply.code(400).send({ error: 'Datos inválidos', detalle: body.error.flatten() })

    const existente = await prisma.campana.findFirst({
      where: { id, lote: { campo: { organizacionId } } },
    })
    if (!existente) return reply.code(404).send({ error: 'Campaña no encontrada' })

    const { nombre, cultivo, presupuesto, fechaFin } = body.data
    const data: any = {}
    if (nombre !== undefined)      data.nombre = nombre
    if (cultivo !== undefined)     data.cultivo = cultivo
    if (presupuesto !== undefined) data.presupuesto = presupuesto
    if (fechaFin !== undefined)    data.fechaFin = fechaFin ? new Date(fechaFin) : null

    const campana = await prisma.campana.update({
      where: { id },
      data,
      include: { lote: { select: { id: true, nombre: true, hectareas: true } } },
    })

    return reply.send(campana)
  })
}
