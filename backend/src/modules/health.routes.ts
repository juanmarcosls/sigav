import { FastifyInstance } from 'fastify'
import { prisma } from '../../src/config/prisma'
import { redis } from '../../src/config/redis'

export async function healthRoutes(app: FastifyInstance) {

  // GET /health — verificación rápida
  app.get('/health', async (_req, reply) => {
    return reply.send({ status: 'ok', timestamp: new Date().toISOString() })
  })

  // GET /health/full — verifica DB y Redis
  app.get('/health/full', async (_req, reply) => {
    const checks = {
      api:      'ok',
      database: 'unknown',
      redis:    'unknown',
    }

    // Verificar PostgreSQL
    try {
      await prisma.$queryRaw`SELECT 1`
      checks.database = 'ok'
    } catch {
      checks.database = 'error'
    }

    // Verificar Redis
    try {
      await redis.ping()
      checks.redis = 'ok'
    } catch {
      checks.redis = 'error'
    }

    const allOk = Object.values(checks).every(v => v === 'ok')

    return reply
      .code(allOk ? 200 : 503)
      .send({ status: allOk ? 'ok' : 'degraded', checks })
  })
}
