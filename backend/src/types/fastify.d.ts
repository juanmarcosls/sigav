// Extiende los tipos de Fastify para reconocer el decorador "authenticate"
// que agregamos en server.ts con app.decorate('authenticate', ...)

import { FastifyRequest, FastifyReply } from 'fastify'

declare module 'fastify' {
  interface FastifyInstance {
    authenticate(request: FastifyRequest, reply: FastifyReply): Promise<void>
  }
}

// También extendemos el payload del usuario autenticado en el JWT
declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: {
      usuarioId:      string
      organizacionId: string
      rol:            string
      nombre:         string
    }
    user: {
      usuarioId:      string
      organizacionId: string
      rol:            string
      nombre:         string
    }
  }
}