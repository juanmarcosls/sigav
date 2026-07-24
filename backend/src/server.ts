import Fastify from 'fastify'
import cors from '@fastify/cors'
import jwt from '@fastify/jwt'
import { env } from './config/env'
import { prisma } from './config/prisma'
import { redis } from './config/redis'
import { logger } from './utils/logger'
import { healthRoutes } from './modules/health.routes'
import { whatsappRoutes } from './modules/whatsapp/whatsapp.routes'
import { authRoutes } from './modules/auth/auth.routes'
import { lotesRoutes } from './modules/lotes/lotes.routes'
import { stockRoutes } from './modules/stock/stock.routes'
import { costosRoutes } from './modules/costos/costos.routes'
import { reportesRoutes } from './modules/reportes/reportes.routes'
import { usuariosRoutes } from './modules/usuarios/usuarios.routes'
import { iniciarWorker } from './modules/ia/audio.worker'
import { audioRoutes } from './modules/audio/audio.routes'
import { registroRoutes } from './modules/auth/registro.routes'
import { opcionesRoutes } from './modules/audio/opciones.routes'
import { campanasRoutes } from './modules/campanas/campanas.routes'
import { granosRoutes } from './modules/granos/granos.routes'
import { haciendaRoutes } from './modules/hacienda/hacienda.routes'
import { combustibleRoutes } from './modules/combustible/combustible.routes'
import { resumenStocksRoutes } from './modules/resumen-stocks/resumen-stocks.routes'

async function buildServer() {
  const app = Fastify({
    logger: false, // Usamos nuestro logger propio
  })

  // ── Plugins globales ──────────────────────────────────────────
  await app.register(cors, {
    origin: process.env.NODE_ENV === 'production'
      ? [process.env.FRONTEND_URL ?? '']
      : true,
  })

  await app.register(jwt, {
    secret: env.JWT_SECRET,
  })

  // ── Decorador de autenticación ────────────────────────────────
  app.decorate('authenticate', async function (request: any, reply: any) {
    try {
      await request.jwtVerify()
    } catch {
      reply.code(401).send({ error: 'Token inválido o expirado' })
    }
  })

  // ── Rutas ─────────────────────────────────────────────────────
  await app.register(healthRoutes)
  await app.register(whatsappRoutes)
  await app.register(authRoutes,   { prefix: '/api/auth'   })
  await app.register(lotesRoutes,  { prefix: '/api/lotes'  })
  await app.register(stockRoutes,  { prefix: '/api/stock'  })
  await app.register(costosRoutes, { prefix: '/api/costos' })
  await app.register(reportesRoutes, { prefix: '/api/reportes' })
  await app.register(usuariosRoutes, { prefix: '/api/usuarios' })
  await app.register(audioRoutes, { prefix: '/api/audio' })
  await app.register(registroRoutes, { prefix: '/api/auth' })
  await app.register(opcionesRoutes, { prefix: '/api/audio' })
  await app.register(campanasRoutes, { prefix: '/api/campanas' })
  await app.register(granosRoutes, { prefix: '/api/granos' })
  await app.register(haciendaRoutes, { prefix: '/api/hacienda' })
  await app.register(combustibleRoutes, { prefix: '/api/combustible' })
  await app.register(resumenStocksRoutes, { prefix: '/api/resumen-stocks' })

  // ── Manejador de errores global ───────────────────────────────
  app.setErrorHandler((error, _request, reply) => {
    logger.error('Error no manejado:', error)
    if (error.validation) {
      return reply.code(400).send({ error: 'Datos inválidos', detalle: error.validation })
    }
    return reply.code(error.statusCode ?? 500).send({
      error: error.message ?? 'Error interno del servidor',
    })
  })

  app.setNotFoundHandler((_request, reply) => {
    reply.code(404).send({ error: 'Ruta no encontrada' })
  })

  return app
}

// ── Arranque ──────────────────────────────────────────────────────
async function main() {
  try {
    const app = await buildServer()

    await prisma.$connect()
    logger.info('✅ PostgreSQL conectado')

    redis.ping()

    iniciarWorker()

    await app.listen({ port: env.PORT, host: '0.0.0.0' })
    logger.info(`🚀 Servidor corriendo en http://localhost:${env.PORT}`)
    logger.info(`📋 Health: http://localhost:${env.PORT}/health/full`)
    logger.info(`📡 APIs:   http://localhost:${env.PORT}/api/...`)

  } catch (error) {
    logger.error('Error al iniciar el servidor:', error)
    process.exit(1)
  }
}

process.on('SIGINT',  () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))

async function shutdown(signal: string) {
  logger.info(`${signal} recibido, cerrando servidor...`)
  await prisma.$disconnect()
  await redis.quit()
  process.exit(0)
}



main()
