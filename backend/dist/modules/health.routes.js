"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.healthRoutes = healthRoutes;
const prisma_1 = require("../config/prisma");
const redis_1 = require("../config/redis");
async function healthRoutes(app) {
    // GET /health — verificación rápida
    app.get('/health', async (_req, reply) => {
        return reply.send({ status: 'ok', timestamp: new Date().toISOString() });
    });
    // GET /health/full — verifica DB y Redis
    app.get('/health/full', async (_req, reply) => {
        const checks = {
            api: 'ok',
            database: 'unknown',
            redis: 'unknown',
        };
        // Verificar PostgreSQL
        try {
            await prisma_1.prisma.$queryRaw `SELECT 1`;
            checks.database = 'ok';
        }
        catch {
            checks.database = 'error';
        }
        // Verificar Redis
        try {
            await redis_1.redis.ping();
            checks.redis = 'ok';
        }
        catch {
            checks.redis = 'error';
        }
        const allOk = Object.values(checks).every(v => v === 'ok');
        return reply
            .code(allOk ? 200 : 503)
            .send({ status: allOk ? 'ok' : 'degraded', checks });
    });
}
//# sourceMappingURL=health.routes.js.map