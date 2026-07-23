// backend/src/modules/auth/registro.routes.ts
//
// Permite que un usuario nuevo se registre desde la app
// con su telefono, nombre y PIN de 6 digitos.
// Queda como OPERARIO de la organizacion principal por defecto.
// El telefono lo escribe el usuario como "caracteristica y numero"
// (sin 0, sin 15, sin +54) y se normaliza antes de guardar/buscar.
// El PIN se guarda hasheado con bcrypt, nunca en texto plano.
//
// Tambien vive aca el endpoint de "olvide mi PIN": el usuario
// solicita el reseteo (sin verificacion fuerte, porque no tenemos
// SMS/WhatsApp real todavia), un ADMIN lo aprueba con un click desde
// Usuarios, y recien ahi el usuario puede fijar un PIN nuevo el mismo.

import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import bcrypt from 'bcrypt'
import { prisma } from '../../config/prisma'
import { logger } from '../../utils/logger'
import { normalizarTelefono, ERROR_TELEFONO_INVALIDO } from '../../utils/telefono'

const SALT_ROUNDS = 10

const registroSchema = z.object({
  telefono: z.string().min(1, 'Ingresá tu número'),
  nombre: z.string().min(2, 'El nombre es muy corto').max(60),
  pin:    z.string().length(6, 'El PIN debe tener exactamente 6 dígitos').regex(/^\d+$/, 'El PIN solo puede tener números'),
})

const solicitarReseteoSchema = z.object({
  telefono: z.string().min(1, 'Ingresá tu número'),
})

export async function registroRoutes(app: FastifyInstance) {

  // -- GET /api/auth/existe/:telefono --------------------------------
  // Verifica si un telefono ya esta registrado.
  // El frontend lo usa para decidir si mostrar "Ingresar" o "Registrarse".
  app.get<{ Params: { telefono: string } }>('/existe/:telefono', async (request, reply) => {
    const telefonoNormalizado = normalizarTelefono(request.params.telefono)
    if (!telefonoNormalizado) {
      return reply.code(400).send({ error: ERROR_TELEFONO_INVALIDO })
    }

    const usuario = await prisma.usuario.findUnique({
      where:  { telefono: telefonoNormalizado },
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

  // -- POST /api/auth/registro ----------------------------------------
  // Registra un usuario nuevo con telefono, nombre y PIN.
  // Lo asocia a la organizacion principal del sistema.
  app.post('/registro', async (request, reply) => {
    const body = registroSchema.safeParse(request.body)
    if (!body.success) {
      return reply.code(400).send({
        error: 'Datos inválidos',
        detalle: body.error.flatten().fieldErrors,
      })
    }

    const { telefono: telefonoCrudo, nombre, pin } = body.data

    const telefono = normalizarTelefono(telefonoCrudo)
    if (!telefono) {
      return reply.code(400).send({ error: ERROR_TELEFONO_INVALIDO })
    }

    const existente = await prisma.usuario.findUnique({ where: { telefono } })
    if (existente) {
      return reply.code(409).send({ error: 'Ese número ya está registrado. Intentá ingresar con tu PIN.' })
    }

    const organizacion = await prisma.organizacion.findFirst({
      orderBy: { creadoEn: 'asc' },
    })

    if (!organizacion) {
      return reply.code(500).send({ error: 'No hay ninguna organización configurada en el sistema.' })
    }

    const pinHasheado = await bcrypt.hash(pin, SALT_ROUNDS)

    const usuario = await prisma.usuario.create({
      data: {
        telefono,
        nombre:         nombre.trim(),
        pin:            pinHasheado,
        rol:            'OPERARIO',
        organizacionId: organizacion.id,
      },
    })
logger.info(`Nuevo usuario registrado: ${usuario.nombre} (${usuario.telefono}) en org ${organizacion.nombre}`)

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

  // -- POST /api/auth/solicitar-reseteo --------------------------------
  // El usuario pide resetear su PIN porque se lo olvido. No requiere
  // estar logueado (obviamente). No resetea nada todavia -- solo deja
  // marcada la solicitud para que un ADMIN la apruebe desde Usuarios.
  // Responde siempre igual, exista o no el telefono, para no filtrar
  // que numeros estan registrados en el sistema.
  app.post('/solicitar-reseteo', async (request, reply) => {
    const body = solicitarReseteoSchema.safeParse(request.body)
    if (!body.success) {
      return reply.code(400).send({ error: 'Datos inválidos' })
    }

    const telefono = normalizarTelefono(body.data.telefono)
    const mensajeGenerico = 'Si el número está registrado, se envió la solicitud. Un administrador va a habilitarte para elegir un PIN nuevo.'

    if (!telefono) {
      // No revelamos si el formato es invalido por otra razon que no sea UX
      return reply.send({ ok: true, mensaje: mensajeGenerico })
    }

    const usuario = await prisma.usuario.findUnique({ where: { telefono } })
    if (usuario && usuario.activo) {
      await prisma.usuario.update({
        where: { id: usuario.id },
        data:  { pinResetSolicitado: new Date() },
      })
      logger.info(`Solicitud de reseteo de PIN: ${usuario.nombre} (${usuario.telefono})`)
    }

    return reply.send({ ok: true, mensaje: mensajeGenerico })
  })
}
