import Anthropic from '@anthropic-ai/sdk'
import { env } from '../../config/env'
import { logger } from '../../utils/logger'
import {
  SYSTEM_PROMPT_EXTRACCION,
  buildUserPromptExtraccion,
  EntidadExtraida,
} from './prompts'

const anthropic = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY })

export async function extraerEntidades(transcripcion: string): Promise<EntidadExtraida> {
  logger.debug(`Extrayendo entidades de: "${transcripcion}"`)

  const response = await anthropic.messages.create({
    model:      'claude-sonnet-4-6',
    max_tokens: 1024,
    system:     SYSTEM_PROMPT_EXTRACCION,
    messages: [
      {
        role:    'user',
        content: buildUserPromptExtraccion(transcripcion),
      },
    ],
  })

  // Extraer el texto de la respuesta
  const texto = response.content
    .filter(b => b.type === 'text')
    .map(b => (b as { type: 'text'; text: string }).text)
    .join('')

  // Parsear el JSON — Claude puede devolver ```json ... ``` o JSON puro
  const jsonLimpio = texto
    .replace(/```json\s*/g, '')
    .replace(/```\s*/g, '')
    .trim()

  const entidad = JSON.parse(jsonLimpio) as EntidadExtraida

  logger.info(`Entidad extraída: tipo=${entidad.tipo} confianza=${entidad.confianza}`)
  return entidad
}
