import Redis from 'ioredis'
import { env } from './env'

export const redis = new Redis(env.REDIS_URL, {
  maxRetriesPerRequest: null, // Requerido por BullMQ
  enableReadyCheck: false,
})

redis.on('connect', () => console.log('✅ Redis conectado'))
redis.on('error',   (err) => console.error('❌ Redis error:', err))