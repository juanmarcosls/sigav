// backend/src/modules/ia/gemini.service.ts
//
// Reemplaza a whisper.service.ts + claude.service.ts.
// Gemini procesa el audio directamente (multimodal) y devuelve, en una
// sola llamada, tanto la transcripción como las entidades extraídas.
// Usa el free tier de Google AI Studio — sin tarjeta, sin vencimiento.

import { GoogleGenerativeAI } from '@google/generative-ai'
import { env } from '../../config/env'
import { logger } from '../../utils/logger'
import { SYSTEM_PROMPT_EXTRACCION, EntidadExtraida } from './prompts'

const genAI = new GoogleGenerativeAI(env.GEMINI_API_KEY)

// gemini-2.0-flash-exp soporta audio nativo y tiene el free tier más generoso
const MODEL = 'gemini-2.0-flash-lite'

export async function procesarAudioConGemini(
  audioBuffer: Buffer,
  mimeType = 'audio/ogg'
): Promise<EntidadExtraida> {
  logger.debug('Enviando audio a Gemini para transcripción + extracción...')

  const model = genAI.getGenerativeModel({
    model: MODEL,
    systemInstruction: SYSTEM_PROMPT_EXTRACCION,
    generationConfig: {
      responseMimeType: 'application/json', // Fuerza salida JSON válida
      temperature: 0.2,                     // Baja temperatura — queremos extracción precisa, no creativa
    },
  })

  const audioBase64 = audioBuffer.toString('base64')

  const result = await model.generateContent([
    {
      inlineData: {
        mimeType,
        data: audioBase64,
      },
    },
    { text: 'Procesá este audio según las instrucciones del sistema.' },
  ])

  const texto = result.response.text()

  let entidad: EntidadExtraida
  try {
    entidad = JSON.parse(texto)
  } catch (error) {
    logger.error('Gemini devolvió JSON inválido:', texto)
    throw new Error('No se pudo interpretar la respuesta de la IA')
  }

  logger.info(
    `Gemini procesó audio — tipo: ${entidad.tipo}, confianza: ${entidad.confianza}, ` +
    `transcripción: "${entidad.transcripcion?.substring(0, 80)}..."`
  )

  return entidad
}

// ── Función auxiliar para consultas de texto (sin audio) ──────────
// Se usa cuando el productor escribe en vez de mandar audio, o para
// responder preguntas tipo "¿cuánto gasoil me queda?"
export async function consultarGemini(prompt: string): Promise<string> {
  const model = genAI.getGenerativeModel({ model: MODEL })
  const result = await model.generateContent(prompt)
  return result.response.text()
}
