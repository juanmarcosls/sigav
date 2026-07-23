// backend/src/modules/usuarios/usuarios.routes.ts
import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { prisma } from '../../config/prisma'
import { requireAdmin } from '../../middlewares/requireAdmin'
import { normalizarTelefono, ERROR_TELEFONO_INVALIDO } from '../../utils/telefono'

const crearUsuarioSchema = z.object({
  nombre:   z.string().min(2, 'El nombre es muy corto'),
  telefono: z.string().min(1, 'Ingresá el teléfono'),
  email: z.string().email('Email inválido').optional().or(z.literal('')),
  rol:   z.enum(['ADMIN', 'AGRONOMO', 'OPERARIO', 'CONTABLE']),
})

const editarUsuarioSchema = z.object({
  nombre: z.string().min(2).optional(),
  email:  z.string().email().optional().or(z.literal('')),
  rol:    z.enum(['ADMIN', 'AGRONOMO', 'OPERARIO', 'CONTABLE']).optional(),
  activo: z.boolean().optional(),
})

export async function usuariosRoutes(app: FastifyInstance) {
  // Todas las rutas de este módulo requieren estar logueado Y ser ADMIN
  const soloAdmin = { onRequest: [app.authenticate, requireAdmin] }

  // ── GET /api/usuarios — listar todos los usuarios de la organización ─
  app.get('/', soloAdmin, async (request, reply) => {
    const { organizacionId } = request.user as any

    const usuarios = await prisma.usuario.findMany({
      where:   { organizacionId },
      select: {
        id: true, nombre: true, telefono: true, email: true,
        rol: true, activo: true, creadoEn: true,
        pinResetSolicitado: true,
        _count: { select: { audios: true, movimientos: true } },
      },
      orderBy: [{ activo: 'desc' }, { creadoEn: 'asc' }],
    })

    return reply.send(usuarios.map(u => ({
      id:                  u.id,
      nombre:              u.nombre,
      telefono:            u.telefono,
      email:               u.email,
      rol:                 u.rol,
      activo:              u.activo,
      creadoEn:            u.creadoEn,
      audiosEnviados:      u._count.audios,
      movimientos:         u._count.movimientos,
      pinResetSolicitado:  u.pinResetSolicitado,
    })))
  })

  // ── POST /api/usuarios — crear un usuario nuevo ──────────────────
  app.post('/', soloAdmin, async (request, reply) => {
    const body = crearUsuarioSchema.safeParse(request.body)
    if (!body.success) {
      return reply.code(400).send({ error: 'Datos inválidos', detalle: body.error.flatten().fieldErrors })
    }

    const { organizacionId } = request.user as any
    const { nombre, telefono: telefonoCrudo, email, rol } = body.data

    const telefono = normalizarTelefono(telefonoCrudo)
    if (!telefono) {
      return reply.code(400).send({ error: ERROR_TELEFONO_INVALIDO })
    }

    const existente = await prisma.usuario.findUnique({ where: { telefono } })
    if (existente) {
      return reply.code(409).send({ error: 'Ese número de WhatsApp ya está registrado en el sistema' })
    }

    // Se crea sin PIN a propósito -> el usuario elige el suyo la
    // primera vez que ingresa (ver auth.routes.ts /login).
    const usuario = await prisma.usuario.create({
      data: {
        nombre,
        telefono,
        email:          email || null,
        rol,
        organizacionId,
      },
    })

    return reply.code(201).send({
      id: usuario.id, nombre: usuario.nombre, telefono: usuario.telefono,
      email: usuario.email, rol: usuario.rol, activo: usuario.activo,
    })
  })

  // ── PATCH /api/usuarios/:id — editar un usuario existente ───────
  app.patch<{ Params: { id: string } }>('/:id', soloAdmin, async (request, reply) => {
    const { id } = request.params
    const { organizacionId, usuarioId: miPropioId } = request.user as any

    const body = editarUsuarioSchema.safeParse(request.body)
    if (!body.success) {
      return reply.code(400).send({ error: 'Datos inválidos', detalle: body.error.flatten().fieldErrors })
    }

    const objetivo = await prisma.usuario.findFirst({ where: { id, organizacionId } })
    if (!objetivo) return reply.code(404).send({ error: 'Usuario no encontrado' })

    if (id === miPropioId) {
      if (body.data.rol && body.data.rol !== 'ADMIN') {
        return reply.code(400).send({ error: 'No podés cambiar tu propio rol de administrador' })
      }
      if (body.data.activo === false) {
        return reply.code(400).send({ error: 'No podés desactivar tu propia cuenta' })
      }
    }

    const actualizado = await prisma.usuario.update({
      where: { id },
      data: {
        ...(body.data.nombre !== undefined && { nombre: body.data.nombre }),
        ...(body.data.email  !== undefined && { email:  body.data.email || null }),
        ...(body.data.rol    !== undefined && { rol:    body.data.rol }),
        ...(body.data.activo !== undefined && { activo: body.data.activo }),
      },
    })

    return reply.send({
      id: actualizado.id, nombre: actualizado.nombre, telefono: actualizado.telefono,
      email: actualizado.email, rol: actualizado.rol, activo: actualizado.activo,
    })
  })

  // ── PATCH /api/usuarios/:id/resetear-pin — aprobar un "olvidé mi PIN" ─
  // El ADMIN nunca ve ni elige el PIN nuevo. Solo aprueba con un click:
  // el PIN queda en null y el usuario se fija uno propio en su próximo
  // login (mismo mecanismo que un usuario recién creado sin PIN).
  app.patch<{ Params: { id: string } }>('/:id/resetear-pin', soloAdmin, async (request, reply) => {
    const { id } = request.params
    const { organizacionId } = request.user as any

    const objetivo = await prisma.usuario.findFirst({ where: { id, organizacionId } })
    if (!objetivo) return reply.code(404).send({ error: 'Usuario no encontrado' })

    await prisma.usuario.update({
      where: { id },
      data:  { pin: null, pinResetSolicitado: null },
    })

    return reply.send({
      ok: true,
      mensaje: `Listo. ${objetivo.nombre} va a poder elegir un PIN nuevo en su próximo ingreso.`,
    })
  })

  // ── DELETE /api/usuarios/:id — desactivar (no se borra físicamente) ─
  app.delete<{ Params: { id: string } }>('/:id', soloAdmin, async (request, reply) => {
    const { id } = request.params
    const { organizacionId, usuarioId: miPropioId } = request.user as any

    if (id === miPropioId) {
      return reply.code(400).send({ error: 'No podés desactivar tu propia cuenta' })
    }

    const objetivo = await prisma.usuario.findFirst({ where: { id, organizacionId } })
    if (!objetivo) return reply.code(404).send({ error: 'Usuario no encontrado' })

    await prisma.usuario.update({ where: { id }, data: { activo: false } })

    return reply.send({ ok: true, mensaje: 'Usuario desactivado correctamente' })
  })
}
