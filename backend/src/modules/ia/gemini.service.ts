// backend/src/modules/ia/gemini.service.ts
//
// Ahora usa Groq (llama-3.3-70b) para extracción de entidades.
// Gemini fue reemplazado completamente — todo con Groq, sin límites diarios.

import Groq from 'groq-sdk'
import { env } from '../../config/env'
import { logger } from '../../utils/logger'
import { SYSTEM_PROMPT_EXTRACCION, EntidadExtraida } from './prompts'
import { transcribirAudioConGroq } from './groq.service'

const groq = new Groq({ apiKey: env.GROQ_API_KEY })

const MODEL_TEXTO = 'llama-3.3-70b-versatile'

// ── Extraer entidades desde texto transcripto ─────────────────────
export async function extraerEntidadesDeTexto(transcripcion: string): Promise<EntidadExtraida> {
  logger.debug(`Extrayendo entidades de: "${transcripcion.substring(0, 80)}..."`)

  const completion = await groq.chat.completions.create({
    model: MODEL_TEXTO,
    messages: [
      {
        role:    'system',
        content: SYSTEM_PROMPT_EXTRACCION,
      },
      {
        role:    'user',
        content: `Transcripción del audio del productor: "${transcripcion}"\n\nExtrae la información estructurada. Respondé ÚNICAMENTE con JSON válido, sin texto adicional.`,
      },
    ],
    temperature:     0.1,
    response_format: { type: 'json_object' }, // Fuerza salida JSON válida
  })

  const texto = completion.choices[0]?.message?.content ?? ''

  let entidad: EntidadExtraida
try {
  const raw = JSON.parse(texto)

  // Groq Llama devuelve los datos a nivel raíz (no anidados en "datos")
  // Normalizamos para que siempre tenga la estructura esperada
  entidad = {
    transcripcion:        raw.transcripcion ?? transcripcion,
    tipo:                 raw.tipo ?? 'desconocido',
    confianza:            raw.confianza ?? raw.niveles_de_confianza ?? 'media',
    requiereConfirmacion: raw.requiereConfirmacion ?? false,
    mensajeConfirmacion:  raw.mensajeConfirmacion ?? '¿Podés confirmar los datos?',
    advertencias:         raw.advertencias ?? [],
    datos: raw.datos ?? {
      // Si los datos vienen a nivel raíz, los agrupamos
      insumo:        raw.insumo,
      cantidad:      raw.cantidad_total ?? raw.cantidad,
      unidad:        raw.unidad,
      lote:          raw.lote,
      laborRealizada: raw.laborRealizada ?? raw.labor ?? 'Aplicación',
      dosis:         raw.dosis,
      hectareas:     raw.hectareas,
      fecha:         raw.fecha,
    },
  }
} catch {
  logger.error('Groq devolvió JSON inválido:', texto)
  throw new Error('No se pudo interpretar la respuesta de la IA')
}
  return entidad
}

// ── Compatibilidad con el worker de WhatsApp ──────────────────────
export async function procesarAudioConGemini(
  audioBuffer: Buffer,
  mimeType = 'audio/ogg'
): Promise<EntidadExtraida> {
  logger.info('Transcribiendo con Groq (Whisper)...')
  const transcripcion = await transcribirAudioConGroq(audioBuffer, mimeType)

  logger.info('Extrayendo entidades con Groq (Llama)...')
  return extraerEntidadesDeTexto(transcripcion)
}

// ── Consultas de texto libre ──────────────────────────────────────
export async function consultarGemini(prompt: string): Promise<string> {
  const completion = await groq.chat.completions.create({
    model:    MODEL_TEXTO,
    messages: [{ role: 'user', content: prompt }],
  })
  return completion.choices[0]?.message?.content ?? ''
}
