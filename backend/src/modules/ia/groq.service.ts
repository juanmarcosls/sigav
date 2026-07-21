// backend/src/modules/ia/groq.service.ts
//
// Transcribe audio usando Groq + Whisper-large-v3.
// Groq tiene un free tier muy generoso (20hs de audio/día)
// sin tarjeta y sin vencimiento.

import Groq from 'groq-sdk'
import { env } from '../../config/env'
import { logger } from '../../utils/logger'
import * as fs from 'fs'
import * as path from 'path'
import * as os from 'os'

const groq = new Groq({ apiKey: env.GROQ_API_KEY })

export async function transcribirAudioConGroq(
  audioBuffer: Buffer,
  mimeType = 'audio/webm'
): Promise<string> {
  // Groq necesita un archivo temporal — igual que hacíamos con Whisper
  const extension = mimeType.includes('ogg')  ? 'ogg'
                  : mimeType.includes('mp4')  ? 'mp4'
                  : mimeType.includes('mpeg') ? 'mp3'
                  : 'webm'

  const tmpPath = path.join(os.tmpdir(), `sigav_audio_${Date.now()}.${extension}`)

  try {
    fs.writeFileSync(tmpPath, audioBuffer)
    logger.debug(`Audio temporal guardado: ${tmpPath} (${audioBuffer.length} bytes)`)

    const transcripcion = await groq.audio.transcriptions.create({
      file:     fs.createReadStream(tmpPath),
      model:    'whisper-large-v3-turbo', // Más rápido y eficiente, free tier generoso
      language: 'es',
      prompt:   GROQ_PROMPT,
    })

    logger.info(`Groq transcribió: "${transcripcion.text.substring(0, 100)}..."`)
    return transcripcion.text

  } finally {
    if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath)
  }
}

// Contexto agropecuario para mejorar la precisión de transcripción
const GROQ_PROMPT = `
Registro agropecuario en Argentina. Vocabulario:
gasoil, glifosato, urea, atrazina, mosquito, pulverizadora, tractor, cosechadora,
lote, potrero, hectáreas, litros, kilos, toneladas, quintales, soja, maíz, trigo,
girasol, hacienda, ternero, vaca, tambo, verdeo, siembra, cosecha, pulverización,
fertilización, aplicación.
`.trim()
