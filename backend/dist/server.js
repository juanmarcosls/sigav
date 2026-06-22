"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const fastify_1 = __importDefault(require("fastify"));
const cors_1 = __importDefault(require("@fastify/cors"));
const jwt_1 = __importDefault(require("@fastify/jwt"));
const env_1 = require("./config/env");
const prisma_1 = require("./config/prisma");
const redis_1 = require("./config/redis");
const logger_1 = require("./utils/logger");
const health_routes_1 = require("./modules/health.routes");
const whatsapp_routes_1 = require("./modules/whatsapp/whatsapp.routes");
const auth_routes_1 = require("./modules/auth/auth.routes");
const lotes_routes_1 = require("./modules/lotes/lotes.routes");
const stock_routes_1 = require("./modules/stock/stock.routes");
const costos_routes_1 = require("./modules/costos/costos.routes");
const reportes_routes_1 = require("./modules/reportes/reportes.routes");
const usuarios_routes_1 = require("./modules/usuarios/usuarios.routes");
const audio_worker_1 = require("./modules/ia/audio.worker");
async function buildServer() {
    const app = (0, fastify_1.default)({
        logger: false, // Usamos nuestro logger propio
    });
    // ── Plugins globales ──────────────────────────────────────────
    await app.register(cors_1.default, {
        origin: process.env.NODE_ENV === 'production'
            ? [process.env.FRONTEND_URL ?? '']
            : true,
    });
    await app.register(jwt_1.default, {
        secret: env_1.env.JWT_SECRET,
    });
    // ── Decorador de autenticación ────────────────────────────────
    app.decorate('authenticate', async function (request, reply) {
        try {
            await request.jwtVerify();
        }
        catch {
            reply.code(401).send({ error: 'Token inválido o expirado' });
        }
    });
    // ── Rutas ─────────────────────────────────────────────────────
    await app.register(health_routes_1.healthRoutes);
    await app.register(whatsapp_routes_1.whatsappRoutes);
    await app.register(auth_routes_1.authRoutes, { prefix: '/api/auth' });
    await app.register(lotes_routes_1.lotesRoutes, { prefix: '/api/lotes' });
    await app.register(stock_routes_1.stockRoutes, { prefix: '/api/stock' });
    await app.register(costos_routes_1.costosRoutes, { prefix: '/api/costos' });
    await app.register(reportes_routes_1.reportesRoutes, { prefix: '/api/reportes' });
    await app.register(usuarios_routes_1.usuariosRoutes, { prefix: '/api/usuarios' });
    // ── Manejador de errores global ───────────────────────────────
    app.setErrorHandler((error, _request, reply) => {
        logger_1.logger.error('Error no manejado:', error);
        if (error.validation) {
            return reply.code(400).send({ error: 'Datos inválidos', detalle: error.validation });
        }
        return reply.code(error.statusCode ?? 500).send({
            error: error.message ?? 'Error interno del servidor',
        });
    });
    app.setNotFoundHandler((_request, reply) => {
        reply.code(404).send({ error: 'Ruta no encontrada' });
    });
    return app;
}
// ── Arranque ──────────────────────────────────────────────────────
async function main() {
    try {
        const app = await buildServer();
        await prisma_1.prisma.$connect();
        logger_1.logger.info('✅ PostgreSQL conectado');
        redis_1.redis.ping();
        (0, audio_worker_1.iniciarWorker)();
        await app.listen({ port: env_1.env.PORT, host: '0.0.0.0' });
        logger_1.logger.info(`🚀 Servidor corriendo en http://localhost:${env_1.env.PORT}`);
        logger_1.logger.info(`📋 Health: http://localhost:${env_1.env.PORT}/health/full`);
        logger_1.logger.info(`📡 APIs:   http://localhost:${env_1.env.PORT}/api/...`);
    }
    catch (error) {
        logger_1.logger.error('Error al iniciar el servidor:', error);
        process.exit(1);
    }
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
async function shutdown(signal) {
    logger_1.logger.info(`${signal} recibido, cerrando servidor...`);
    await prisma_1.prisma.$disconnect();
    await redis_1.redis.quit();
    process.exit(0);
}
main();
//# sourceMappingURL=server.js.map