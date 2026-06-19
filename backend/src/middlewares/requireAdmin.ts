// backend/src/middlewares/requireAdmin.ts
import { FastifyRequest, FastifyReply } from 'fastify'

// Se usa como segundo guard, después de app.authenticate, en rutas que
// solo el administrador de la organización debería poder ejecutar
// (crear/editar/desactivar usuarios, por ejemplo).
export async function requireAdmin(request: FastifyRequest, reply: FastifyReply) {
  const { rol } = request.user as any

  if (rol !== 'ADMIN') {
    reply.code(403).send({ error: 'Esta acción requiere permisos de administrador' })
  }
}
