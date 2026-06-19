import OpenAI from 'openai'
import { env } from '../../config/env'
import { logger } from '../../utils/logger'
import * as fs from 'fs'
import * as path from 'path'
import * as os from 'os'

const openai = new OpenAI({ apiKey: env.OPENAI_API_KEY })

export async function transcribirAudio(audioBuffer: Buffer, mimeType = 'audio/ogg'): Promise<string> {
  // Whisper necesita un archivo, no un buffer — lo guardamos temporalmente
  const extension = mimeType.includes('ogg') ? 'ogg' : 'mp4'
  const tmpPath = path.join(os.tmpdir(), `sigav_audio_${Date.now()}.${extension}`)

  try {
    fs.writeFileSync(tmpPath, audioBuffer)
    logger.debug(`Audio temporal guardado: ${tmpPath}`)

    const transcripcion = await openai.audio.transcriptions.create({
      file:     fs.createReadStream(tmpPath),
      model:    'whisper-1',
      language: 'es',          // Español — mejora la precisión
      prompt:   WHISPER_PROMPT, // Contexto agropecuario para guiar la transcripción
    })

    logger.info(`Transcripción completada: "${transcripcion.text.substring(0, 80)}..."`)
    return transcripcion.text

  } finally {
    // Siempre borrar el archivo temporal
    if (fs.existsSync(tmpPath)) {
      fs.unlinkSync(tmpPath)
    }
  }
}

// Prompt de contexto para Whisper — mejora el reconocimiento de vocabulario agropecuario
const WHISPER_PROMPT = `
Registro agropecuario en Argentina. Vocabulario común:
gasoil, glifosato, urea, atrazina, mosquito, pulverizadora, tractor, cosechadora,
lote, potrero, hectáreas, litros, kilos, toneladas, quintales, soja, maíz, trigo,
girasol, hacienda, ternero, vaca, tambo, verdeo, siembra, cosecha, pulverización,
fertilización, aplicación, lote El Tala, lote La Paloma.
`.trim()
