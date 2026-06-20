import { z } from 'zod'
import dotenv from 'dotenv'

dotenv.config()

const envSchema = z.object({
  DATABASE_URL:          z.string().min(1),
  REDIS_URL:             z.string().min(1),
  OPENAI_API_KEY:        z.string().min(1),
  ANTHROPIC_API_KEY:     z.string().min(1),
  JWT_SECRET:            z.string().min(16),
  PORT:                  z.string().default('3000').transform(Number),
  NODE_ENV:              z.string().default('development'),

  // URL pública del frontend desplegado — usada para configurar CORS en producción
  FRONTEND_URL:          z.string().optional(),

  // WhatsApp (los agregás cuando tengas la cuenta de Meta)
  WHATSAPP_TOKEN:          z.string().optional(),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
  WHATSAPP_VERIFY_TOKEN:   z.string().optional(),
})

const parsed = envSchema.safeParse(process.env)

if (!parsed.success) {
  console.error('❌ Variables de entorno inválidas:')
  console.error(parsed.error.flatten().fieldErrors)
  process.exit(1)
}

export const env = parsed.data
