// backend/src/modules/combustible/combustible.routes.ts
//
// Vista de "tanques de combustible" con % de ocupacion. No agrega
// stock nuevo -- reutiliza el StockActual/MovimientoStock que ya
// existe para insumos categoria COMBUSTIBLE dentro de depositos
// tipo TANQUE_COMBUSTIBLE. Lo unico nuevo es la capacidad del tanque.

import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { prisma } from '../../config/prisma'
import { requiereRol, ROLES_TODOS_MENOS_CONTABLE } from '../../utils/permisos'

const capacidadSchema = z.object({
  capacidadLitros: z.number().positive(),
})

export async function combustibleRoutes(app: FastifyInstance) {
  // Ver tanques: todos los roles, es dato operativo como el resto del stock.
  const verAuth = { onRequest: [app.authenticate] }

  // Cargar/editar la capacidad de un tanque: todos menos CONTABLE.
  const configurarAuth = { onRequest: [app.authenticate, requiereRol(...ROLES_TODOS_MENOS_CONTABLE)] }

  // ── GET /api/combustible/tanques ─────────────────────────────────
  app.get('/tanques', verAuth, async (request, reply) => {
    const { organizacionId } = request.user as any

    const tanques = await prisma.deposito.findMany({
      where: { organizacionId, tipo: 'TANQUE_COMBUSTIBLE' },
      include: {
        stocks: {
          where:   { insumo: { categoria: 'COMBUSTIBLE' } },
          include: { insumo: { select: { nombre: true, unidad: true } } },
        },
      },
      orderBy: { nombre: 'asc' },
    })

    return reply.send(tanques.map(t => {
      const litrosActuales = t.stocks.reduce((sum, s) => sum + s.cantidad, 0)
      const porcentaje = t.capacidadLitros
        ? Math.round((litrosActuales / t.capacidadLitros) * 1000) / 10
        : null

      return {
        id:                  t.id,
        nombre:              t.nombre,
        capacidadLitros:     t.capacidadLitros,
        litrosActuales:      Math.round(litrosActuales * 10) / 10,
        porcentajeOcupacion: porcentaje,
        insumos: t.stocks.map(s => ({
          nombre:   s.insumo.nombre,
          cantidad: Math.round(s.cantidad * 10) / 10,
          unidad:   s.insumo.unidad,
        })),
        alertaBajo: porcentaje !== null && porcentaje < 20,
      }
    }))
  })

  // ── PATCH /api/combustible/tanques/:id/capacidad ─────────────────
  app.patch<{ Params: { id: string } }>('/tanques/:id/capacidad', configurarAuth, async (request, reply) => {
    const { organizacionId } = request.user as any
    const { id } = request.params

    const body = capacidadSchema.safeParse(request.body)
    if (!body.success) return reply.code(400).send({ error: 'Datos inválidos' })

    const deposito = await prisma.deposito.findFirst({
      where: { id, organizacionId, tipo: 'TANQUE_COMBUSTIBLE' },
    })
    if (!deposito) return reply.code(404).send({ error: 'Tanque no encontrado' })

    const actualizado = await prisma.deposito.update({
      where: { id },
      data:  { capacidadLitros: body.data.capacidadLitros },
    })

    return reply.send({ id: actualizado.id, nombre: actualizado.nombre, capacidadLitros: actualizado.capacidadLitros })
  })
}
