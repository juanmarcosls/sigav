import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { prisma } from '../../config/prisma'
import { normalizarTelefono, ERROR_TELEFONO_INVALIDO } from '../../utils/telefono'

const loginSchema = z.object({
  telefono: z.string().min(1, 'Ingresá tu número'),
  // En producción usarías password hasheada.
  // Para el MVP usamos un PIN numérico simple.
  pin: z.string().length(6),
})

export async function authRoutes(app: FastifyInstance) {

  // POST /api/auth/login
  app.post('/login', async (request, reply) => {
    const body = loginSchema.safeParse(request.body)
    if (!body.success) {
      return reply.code(400).send({ error: 'Datos inválidos', detalle: body.error.flatten() })
    }

    const { telefono: telefonoCrudo, pin } = body.data

    const telefono = normalizarTelefono(telefonoCrudo)
    if (!telefono) {
      return reply.code(400).send({ error: ERROR_TELEFONO_INVALIDO })
    }

    const usuario = await prisma.usuario.findUnique({
      where:   { telefono },
      include: { organizacion: true },
    })

    if (!usuario || !usuario.activo) {
  return reply.code(401).send({ error: 'Credenciales inválidas' })
}

// Si el usuario tiene PIN configurado, verificarlo
// Si no tiene PIN (usuarios creados por admin sin PIN), cualquier PIN funciona
if ((usuario as any).pin && (usuario as any).pin !== pin) {
  return reply.code(401).send({ error: 'PIN incorrecto' })
}

    // TODO: en producción comparar pin hasheado con bcrypt
    // Por ahora cualquier PIN de 6 dígitos funciona para el MVP
    const token = app.jwt.sign(
      {
        usuarioId:      usuario.id,
        organizacionId: usuario.organizacionId,
        rol:            usuario.rol,
        nombre:         usuario.nombre,
      },
      { expiresIn: '7d' }
    )
return reply.send({
      token,
      usuario: {
        id:           usuario.id,
        nombre:       usuario.nombre,
        rol:          usuario.rol,
        organizacion: usuario.organizacion.nombre,
      },
    })
  })

  // GET /api/auth/me — datos del usuario autenticado
  app.get('/me', { onRequest: [app.authenticate] }, async (request, reply) => {
    const payload = request.user as any

    const usuario = await prisma.usuario.findUnique({
      where:   { id: payload.usuarioId },
      include: { organizacion: true },
    })

    if (!usuario) return reply.code(404).send({ error: 'Usuario no encontrado' })

    return reply.send({
      id:           usuario.id,
      nombre:       usuario.nombre,
      telefono:     usuario.telefono,
      rol:          usuario.rol,
      organizacion: {
        id:     usuario.organizacion.id,
        nombre: usuario.organizacion.nombre,
        plan:   usuario.organizacion.plan,
      },
    })
  })
}
