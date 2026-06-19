import { FastifyInstance } from 'fastify'
import { prisma } from '../../config/prisma'
import { logger } from '../../utils/logger'
import { env } from '../../config/env'
import { encolarAudio } from './audio.queue'
import { enviarMensaje, Mensajes } from './whatsapp.service'
import {
  WhatsAppWebhookPayload,
  WhatsAppMessage,
} from './whatsapp.types'

export async function whatsappRoutes(app: FastifyInstance) {

  // ── GET /webhook — verificación inicial de Meta ─────────────────
  // Meta llama a este endpoint cuando configurás el webhook en el panel
  app.get('/webhook', async (request, reply) => {
    const {
      'hub.mode':        mode,
      'hub.verify_token': token,
      'hub.challenge':   challenge,
    } = request.query as Record<string, string>

    if (mode === 'subscribe' && token === env.WHATSAPP_VERIFY_TOKEN) {
      logger.info('✅ Webhook de WhatsApp verificado por Meta')
      return reply.code(200).send(challenge)
    }

    logger.warn('❌ Intento de verificación con token incorrecto')
    return reply.code(403).send('Forbidden')
  })

  // ── POST /webhook — recepción de mensajes entrantes ────────────
  app.post<{ Body: WhatsAppWebhookPayload }>('/webhook', async (request, reply) => {
    // Meta espera 200 OK en menos de 5 segundos — respondemos YA
    // y procesamos en segundo plano
    reply.code(200).send('OK')

    const body = request.body

    // Validar que es un evento de WhatsApp
    if (body.object !== 'whatsapp_business_account') return

    for (const entry of body.entry ?? []) {
      for (const change of entry.changes ?? []) {
        const value = change.value
        if (!value.messages?.length) continue

        for (const message of value.messages) {
          await procesarMensaje(message, value.contacts?.[0]?.wa_id ?? message.from)
        }
      }
    }
  })
}

// ── Lógica de procesamiento de cada mensaje ───────────────────────
async function procesarMensaje(message: WhatsAppMessage, telefono: string) {
  logger.info(`Mensaje recibido de ${telefono} — tipo: ${message.type}`)

  // Buscar el usuario registrado por su número de WhatsApp
  const usuario = await prisma.usuario.findUnique({
    where:   { telefono },
    include: { organizacion: true },
  })

  if (!usuario) {
    logger.warn(`Número no registrado: ${telefono}`)
    await enviarMensaje(telefono, Mensajes.noRegistrado)
    return
  }

  if (!usuario.activo) {
    await enviarMensaje(telefono, '❌ Tu usuario está desactivado. Contactá al administrador.')
    return
  }

  // ── Mensaje de audio (flujo principal) ──────────────────────────
  if (message.type === 'audio' && message.audio) {
    await enviarMensaje(telefono, Mensajes.recibido)

    // Crear registro del audio en la DB con estado PENDIENTE
    const audioRegistro = await prisma.audioRegistro.create({
      data: {
        usuarioId:      usuario.id,
        organizacionId: usuario.organizacionId,
        urlAudio:       '',                    // Se completa cuando lo subimos a R2
        estadoProceso:  'PENDIENTE',
      },
    })

    // Encolar para procesamiento asincrónico
    await encolarAudio({
      audioId:        audioRegistro.id,
      mediaId:        message.audio.id,       // ID del archivo en los servidores de Meta
      telefono,
      usuarioId:      usuario.id,
      organizacionId: usuario.organizacionId,
      timestamp:      Date.now(),
    })

    return
  }

  // ── Mensaje de texto (consultas al sistema) ──────────────────────
  if (message.type === 'text' && message.text) {
    const texto = message.text.body.toLowerCase().trim()

    // Comandos básicos de texto
    if (texto === 'hola' || texto === 'hi') {
      await enviarMensaje(telefono, Mensajes.bienvenida(usuario.nombre))
      return
    }

    if (texto === 'stock' || texto === 'inventario') {
      await responderStockResumen(telefono, usuario.organizacionId)
      return
    }

    // Para el resto, informamos que use audio o el dashboard
    await enviarMensaje(
      telefono,
      '🎙️ Mandame un audio con lo que querés registrar, o escribí *stock* para ver el inventario actual.'
    )
    return
  }

  // Tipo de mensaje no soportado
  await enviarMensaje(
    telefono,
    '⚠️ Solo proceso mensajes de voz o texto. Mandame un audio con lo que hiciste en el campo.'
  )
}

// ── Respuesta rápida de stock por texto ───────────────────────────
async function responderStockResumen(telefono: string, organizacionId: string) {
  const stocks = await prisma.stockActual.findMany({
    where: {
      deposito: { organizacionId },
      cantidad: { gt: 0 },
    },
    include: {
      insumo:   { select: { nombre: true, unidad: true } },
      deposito: { select: { nombre: true } },
    },
    orderBy: { actualizadoEn: 'desc' },
    take: 10,
  })

  if (!stocks.length) {
    await enviarMensaje(telefono, '📦 No hay stock registrado aún.')
    return
  }

  const lineas = stocks.map(s =>
    `• ${s.insumo.nombre}: ${s.cantidad} ${s.insumo.unidad.toLowerCase()} (${s.deposito.nombre})`
  )

  await enviarMensaje(
    telefono,
    `📦 *Stock actual:*\n${lineas.join('\n')}`
  )
}
