import { Queue } from 'bullmq'
import { redis } from '../../config/redis'
import { AudioJob } from './whatsapp.types'
import { logger } from '../../utils/logger'

// La cola recibe trabajos y los procesa el worker (siguiente archivo)
export const audioQueue = new Queue<AudioJob>('audio-processing', {
  connection: redis,
  defaultJobOptions: {
    attempts:    3,           // Reintentos si falla
    backoff: {
      type:  'exponential',
      delay: 2000,            // 2s, 4s, 8s entre reintentos
    },
    removeOnComplete: 100,    // Guarda los últimos 100 trabajos completados
    removeOnFail:     50,     // Guarda los últimos 50 fallidos para debug
  },
})

export async function encolarAudio(job: AudioJob): Promise<void> {
  await audioQueue.add('procesar-audio', job, {
    jobId: job.audioId,       // Evita duplicados si el webhook llega dos veces
  })
  logger.info(`Audio encolado: ${job.audioId} de ${job.telefono}`)
}
