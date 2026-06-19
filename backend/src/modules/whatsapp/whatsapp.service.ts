import { env } from '../../config/env'
import { logger } from '../../utils/logger'

const WA_API_URL = 'https://graph.facebook.com/v19.0'

// ── Enviar mensaje de texto al productor ──────────────────────────
export async function enviarMensaje(telefono: string, texto: string): Promise<void> {
  if (!env.WHATSAPP_TOKEN || !env.WHATSAPP_PHONE_NUMBER_ID) {
    // En desarrollo sin credenciales, sólo logueamos
    logger.debug(`[WA Mock] → ${telefono}: ${texto}`)
    return
  }

  try {
    const res = await fetch(
      `${WA_API_URL}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${env.WHATSAPP_TOKEN}`,
          'Content-Type':  'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to:   telefono,
          type: 'text',
          text: { body: texto },
        }),
      }
    )

    if (!res.ok) {
      const error = await res.json()
      logger.error('Error enviando mensaje WA:', error)
    }
  } catch (error) {
    logger.error('Error de red al enviar mensaje WA:', error)
  }
}

// ── Descargar el audio desde los servidores de Meta ───────────────
export async function descargarAudio(mediaId: string): Promise<Buffer> {
  if (!env.WHATSAPP_TOKEN) {
    throw new Error('WHATSAPP_TOKEN no configurado')
  }

  // Paso 1: obtener la URL del archivo
  const metaRes = await fetch(`${WA_API_URL}/${mediaId}`, {
    headers: { 'Authorization': `Bearer ${env.WHATSAPP_TOKEN}` },
  })

  if (!metaRes.ok) {
    throw new Error(`No se pudo obtener URL del audio: ${metaRes.status}`)
  }

  const { url } = await metaRes.json() as { url: string }

  // Paso 2: descargar el contenido binario
  const audioRes = await fetch(url, {
    headers: { 'Authorization': `Bearer ${env.WHATSAPP_TOKEN}` },
  })

  if (!audioRes.ok) {
    throw new Error(`No se pudo descargar el audio: ${audioRes.status}`)
  }

  const buffer = await audioRes.arrayBuffer()
  return Buffer.from(buffer)
}

// ── Mensajes predefinidos ─────────────────────────────────────────
export const Mensajes = {
  recibido:    '⏳ Recibí tu audio, lo estoy procesando...',
  error:       '❌ Hubo un problema procesando tu mensaje. Intentá de nuevo.',
  noRegistrado: '❌ Tu número no está registrado en el sistema. Contactá al administrador.',
  bienvenida:  (nombre: string) =>
    `👋 ¡Hola ${nombre}! Mandame un audio con lo que hiciste en el campo y lo registro automáticamente.`,
}
