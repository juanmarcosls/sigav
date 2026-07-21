// backend/src/modules/ia/gemini.service.ts
//
// Ahora Gemini solo hace EXTRACCIÓN DE ENTIDADES desde texto.
// La transcripción del audio la hace Groq (groq.service.ts).
// Esto separa las responsabilidades y evita agotar el quota de Gemini
// con tokens de audio (que consumen 10x más que texto).

import { GoogleGenerativeAI } from '@google/generative-ai'
import { env } from '../../config/env'
import { logger } from '../../utils/logger'
import { SYSTEM_PROMPT_EXTRACCION, EntidadExtraida } from './prompts'

const genAI = new GoogleGenerativeAI(env.GEMINI_API_KEY)
const MODEL  = 'gemini-2.0-flash-lite'

// ── Extraer entidades desde texto transcripto ─────────────────────
// Recibe el texto de Groq/Whisper y devuelve el JSON estructurado.
export async function extraerEntidadesDeTexto(transcripcion: string): Promise<EntidadExtraida> {
  logger.debug(`Extrayendo entidades de: "${transcripcion.substring(0, 80)}..."`)

  const model = genAI.getGenerativeModel({
    model: MODEL,
    systemInstruction: SYSTEM_PROMPT_EXTRACCION,
    generationConfig: {
      responseMimeType: 'application/json',
      temperature: 0.1,
    },
  })

  const result = await model.generateContent([
    {
      text: `Transcripción del audio del productor: "${transcripcion}"\n\nExtrae la información estructurada según las instrucciones del sistema.`,
    },
  ])

  const texto = result.response.text()

  let entidad: EntidadExtraida
  try {
    entidad = JSON.parse(texto)
  } catch {
    logger.error('Gemini devolvió JSON inválido:', texto)
    throw new Error('No se pudo interpretar la respuesta de la IA')
  }

  // Como ahora recibimos texto (no audio), la transcripción viene de Groq
  // — la seteamos manualmente si Gemini no la incluyó
  if (!entidad.transcripcion) {
    entidad.transcripcion = transcripcion
  }

  logger.info(`Gemini extrajo: tipo=${entidad.tipo}, confianza=${entidad.confianza}`)
  return entidad
}

// ── Mantener compatibilidad con el worker de WhatsApp ─────────────
// El worker de audio de WhatsApp todavía usa procesarAudioConGemini.
// Lo reemplazamos para que use Groq + Gemini en vez de Gemini solo.
export async function procesarAudioConGemini(
  audioBuffer: Buffer,
  mimeType = 'audio/ogg'
): Promise<EntidadExtraida> {
  const { transcribirAudioConGroq } = await import('./groq.service')

  logger.info('Transcribiendo con Groq...')
  const transcripcion = await transcribirAudioConGroq(audioBuffer, mimeType)

  logger.info('Extrayendo entidades con Gemini...')
  return extraerEntidadesDeTexto(transcripcion)
}

// ── Consultas de texto libre ──────────────────────────────────────
export async function consultarGemini(prompt: string): Promise<string> {
  const model  = genAI.getGenerativeModel({ model: MODEL })
  const result = await model.generateContent(prompt)
  return result.response.text()
}
