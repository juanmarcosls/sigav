// backend/src/utils/permisos.ts
//
// Helper único para restringir rutas por rol. Se usa como un
// onRequest más, encadenado después de app.authenticate:
//
//   app.patch('/:id', {
//     onRequest: [app.authenticate, requiereRol('ADMIN', 'AGRONOMO')],
//   }, async (request, reply) => { ... })
//
// Si el día de mañana cambia la matriz de permisos, se toca UN
// solo lugar (este archivo + la lista de roles en cada ruta),
// en vez de ir a buscar ifs sueltos por todo el backend.

import { FastifyRequest, FastifyReply } from 'fastify'
import { Rol } from '@prisma/client'

export function requiereRol(...rolesPermitidos: Rol[]) {
  return async function (request: FastifyRequest, reply: FastifyReply) {
    const { rol } = request.user as any
    if (!rolesPermitidos.includes(rol)) {
      return reply.code(403).send({ error: 'No tenés permisos para realizar esta acción' })
    }
  }
}

// ── Grupos reutilizables, por si varias rutas comparten la misma
// combinación (evita repetir la lista de roles a mano cada vez) ──
export const ROLES_TODOS_MENOS_CONTABLE: Rol[] = ['ADMIN', 'AGRONOMO', 'OPERARIO']
export const ROLES_GESTION_FINANCIERA:   Rol[] = ['ADMIN', 'AGRONOMO']
export const ROLES_LECTURA_FINANCIERA:   Rol[] = ['ADMIN', 'AGRONOMO', 'CONTABLE']
export const ROLES_EXPORTAR_REPORTES:    Rol[] = ['ADMIN', 'AGRONOMO', 'CONTABLE']
