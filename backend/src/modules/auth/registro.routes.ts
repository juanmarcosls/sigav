// backend/src/modules/auth/registro.routes.ts
//
// Permite que un usuario nuevo se registre desde la app
// con su teléfono, nombre y PIN de 6 dígitos.
// Queda como OPERARIO de la organización principal por defecto.

import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { prisma } from '../../config/prisma'
import { logger } from '../../utils/logger'

const registroSchema = z.object({
  telefono: z.string()
    .min(10, 'El teléfono debe incluir código de país')
    .regex(/^\d+$/, 'Solo números, sin espacios ni símbolos'),
  nombre: z.string().min(2, 'El nombre es muy corto').max(60),
  pin:    z.string().length(6, 'El PIN debe tener exactamente 6 dígitos').regex(/^\d+$/, 'El PIN solo puede tener números'),
})

export async function registroRoutes(app: FastifyInstance) {

  // ── GET /api/auth/existe/:telefono ────────────────────────────
  // Verifica si un teléfono ya está registrado.
  // El frontend lo usa para decidir si mostrar "Ingresar" o "Registrarse".
  app.get<{ Params: { telefono: string } }>('/existe/:telefono', async (request, reply) => {
    const { telefono } = request.params

    const usuario = await prisma.usuario.findUnique({
      where:  { telefono },
      select: { id: true, nombre: true, activo: true },
    })

    if (!usuario) {
      return reply.send({ existe: false })
    }

    if (!usuario.activo) {
      return reply.send({ existe: true, activo: false, mensaje: 'Tu cuenta está desactivada. Contactá al administrador.' })
    }

    return reply.send({ existe: true, activo: true, nombre: usuario.nombre })
  })

  // ── POST /api/auth/registro ───────────────────────────────────
  // Registra un usuario nuevo con teléfono, nombre y PIN.
  // Lo asocia a la organización principal del sistema.
  app.post('/registro', async (request, reply) => {
    const body = registroSchema.safeParse(request.body)
    if (!body.success) {
      return reply.code(400).send({
        error: 'Datos inválidos',
        detalle: body.error.flatten().fieldErrors,
      })
    }

    const { telefono, nombre, pin } = body.data

    // Verificar que no exista ya
    const existente = await prisma.usuario.findUnique({ where: { telefono } })
    if (existente) {
      return reply.code(409).send({ error: 'Ese número ya está registrado. Intentá ingresar con tu PIN.' })
    }

    // Obtener la organización principal (la única por ahora)
    const organizacion = await prisma.organizacion.findFirst({
      orderBy: { creadoEn: 'asc' },
    })

    if (!organizacion) {
      return reply.code(500).send({ error: 'No hay ninguna organización configurada en el sistema.' })
    }

    // Crear el usuario
    const usuario = await prisma.usuario.create({
      data: {
        telefono,
        nombre:         nombre.trim(),
        pin,
        rol:            'OPERARIO',
        organizacionId: organizacion.id,
      },
    })

    logger.info(`Nuevo usuario registrado: ${usuario.nombre} (${usuario.telefono}) en org ${organizacion.nombre}`)

    // Generar token JWT igual que en el login
    const token = app.jwt.sign(
      {
        usuarioId:      usuario.id,
        organizacionId: usuario.organizacionId,
        rol:            usuario.rol,
        nombre:         usuario.nombre,
      },
      { expiresIn: '7d' }
    )

    return reply.code(201).send({
      token,
      usuario: {
        id:     usuario.id,
        nombre: usuario.nombre,
        rol:    usuario.rol,
        telefono: usuario.telefono,
      },
    })
  })
}
