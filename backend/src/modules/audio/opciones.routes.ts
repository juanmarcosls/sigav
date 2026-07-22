// backend/src/modules/audio/opciones.routes.ts
import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { prisma } from '../../config/prisma'
import { mejoresCoincidencias, similitud, UMBRAL_AUTO, UMBRAL_SUGERIDO } from '../ia/similitud'
import { CategoriaInsumo, UnidadMedida, TipoDeposito } from '@prisma/client'

const querySchema = z.object({
  tipo:  z.enum(['lote', 'insumo', 'deposito']),
  texto: z.string().optional().default(''),
})

export async function opcionesRoutes(app: FastifyInstance) {
  const auth = { onRequest: [app.authenticate] }

  // ── Autocompletar: coincidencias existentes para lo que dijo el productor ──
  app.get('/opciones', auth, async (request, reply) => {
    const { organizacionId } = request.user as any
    const parsed = querySchema.safeParse(request.query)
    if (!parsed.success) return reply.code(400).send({ error: 'Parámetros inválidos' })
    const { tipo, texto } = parsed.data

    let items: { id: string; nombre: string; aliases: string[] }[] = []

    if (tipo === 'lote') {
      items = await prisma.lote.findMany({
        where: { campo: { organizacionId } },
        select: { id: true, nombre: true, aliases: true },
        orderBy: { nombre: 'asc' },
      })
    } else if (tipo === 'insumo') {
      items = await prisma.insumo.findMany({
        where: { organizacionId },
        select: { id: true, nombre: true, aliases: true },
        orderBy: { nombre: 'asc' },
      })
    } else {
      const depositos = await prisma.deposito.findMany({
        where: { organizacionId },
        select: { id: true, nombre: true },
        orderBy: { nombre: 'asc' },
      })
      items = depositos.map(d => ({ ...d, aliases: [] }))
    }

    if (!texto.trim()) {
      return reply.send({ coincidencias: items.map(i => ({ id: i.id, nombre: i.nombre, score: 0 })), matchFuerte: null, sugerirCrear: false })
    }

    // Score = mejor entre similitud del nombre y similitud contra cada alias
    const puntuados = items.map(item => {
      const scoreNombre = similitud(texto, item.nombre)
      const scoreAlias  = item.aliases.reduce((max, a) => Math.max(max, similitud(texto, a)), 0)
      return { id: item.id, nombre: item.nombre, score: Math.max(scoreNombre, scoreAlias) }
    }).sort((a, b) => b.score - a.score).slice(0, 5)

    const mejor = puntuados[0]

    return reply.send({
      coincidencias: puntuados,
      matchFuerte:  mejor && mejor.score >= UMBRAL_AUTO ? mejor : null,
      sugerirCrear: !mejor || mejor.score < UMBRAL_SUGERIDO,
    })
  })

  // ── Campos disponibles (para elegir al crear un lote o depósito nuevo) ──
  app.get('/opciones/campos', auth, async (request, reply) => {
    const { organizacionId } = request.user as any
    const campos = await prisma.campo.findMany({
      where: { organizacionId },
      select: { id: true, nombre: true },
      orderBy: { nombre: 'asc' },
    })
    return reply.send(campos)
  })

  // ── Crear una entidad nueva "al vuelo" ─────────────────────────
  const crearLoteSchema = z.object({
    tipo: z.literal('lote'),
    nombre: z.string().min(1),
    campoId: z.string(),
    hectareas: z.number().positive(),
  })
  const crearInsumoSchema = z.object({
    tipo: z.literal('insumo'),
    nombre: z.string().min(1),
    categoria: z.nativeEnum(CategoriaInsumo),
    unidad: z.nativeEnum(UnidadMedida),
  })
  const crearDepositoSchema = z.object({
    tipo: z.literal('deposito'),
    nombre: z.string().min(1),
    tipoDeposito: z.nativeEnum(TipoDeposito),
    campoId: z.string().optional(),
  })

  app.post('/opciones/crear', auth, async (request, reply) => {
    const { organizacionId } = request.user as any
    const body = request.body as any

    if (body?.tipo === 'lote') {
  const parsed = crearLoteSchema.safeParse(body)
  if (!parsed.success) return reply.code(400).send({ error: 'Datos inválidos', detalle: parsed.error.flatten() })
  const campo = await prisma.campo.findFirst({ where: { id: parsed.data.campoId, organizacionId } })
  if (!campo) return reply.code(400).send({ error: 'Campo inválido' })

  const lote = await prisma.$transaction(async (tx) => {
    const nuevoLote = await tx.lote.create({
      data: { nombre: parsed.data.nombre, hectareas: parsed.data.hectareas, campoId: campo.id },
    })
    // Campaña "default" para que el lote aparezca de entrada en Costos/Lotes.
    // El usuario puede editar el cultivo/presupuesto real desde el dashboard después.
    await tx.campana.create({
      data: {
        nombre:      `Campaña ${new Date().getFullYear()}`,
        cultivo:     'OTRO',
        fechaInicio: new Date(),
        loteId:      nuevoLote.id,
      },
    })
    return nuevoLote
  })

  return reply.code(201).send({ id: lote.id, nombre: lote.nombre })
}

    if (body?.tipo === 'insumo') {
      const parsed = crearInsumoSchema.safeParse(body)
      if (!parsed.success) return reply.code(400).send({ error: 'Datos inválidos', detalle: parsed.error.flatten() })
      const insumo = await prisma.insumo.create({ data: { nombre: parsed.data.nombre, categoria: parsed.data.categoria, unidad: parsed.data.unidad, organizacionId } })
      return reply.code(201).send({ id: insumo.id, nombre: insumo.nombre })
    }

    if (body?.tipo === 'deposito') {
      const parsed = crearDepositoSchema.safeParse(body)
      if (!parsed.success) return reply.code(400).send({ error: 'Datos inválidos', detalle: parsed.error.flatten() })
      const deposito = await prisma.deposito.create({ data: { nombre: parsed.data.nombre, tipo: parsed.data.tipoDeposito, organizacionId, campoId: parsed.data.campoId } })
      return reply.code(201).send({ id: deposito.id, nombre: deposito.nombre })
    }

    return reply.code(400).send({ error: 'Tipo inválido' })
  })
}