import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import bcrypt from 'bcrypt'
import { prisma } from '../../config/prisma'
import { normalizarTelefono, ERROR_TELEFONO_INVALIDO } from '../../utils/telefono'

const SALT_ROUNDS = 10

const loginSchema = z.object({
  telefono: z.string().min(1, 'Ingresá tu número'),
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

    const pinAlmacenado = (usuario as any).pin as string | null

    if (!pinAlmacenado) {
      // Usuario creado por un ADMIN sin PIN todavia (ver usuarios.routes.ts).
      // Es su primer ingreso: el PIN que escribe ahora queda fijado
      // como su PIN definitivo, siempre hasheado, nunca en texto plano.
      const pinHasheado = await bcrypt.hash(pin, SALT_ROUNDS)
      await prisma.usuario.update({ where: { id: usuario.id }, data: { pin: pinHasheado } })
    } else {
      const coincide = await bcrypt.compare(pin, pinAlmacenado)
      if (!coincide) {
        return reply.code(401).send({ error: 'PIN incorrecto' })
      }
    }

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
