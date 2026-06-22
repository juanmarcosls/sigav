"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.audioQueue = void 0;
exports.encolarAudio = encolarAudio;
const bullmq_1 = require("bullmq");
const redis_1 = require("../../config/redis");
const logger_1 = require("../../utils/logger");
// La cola recibe trabajos y los procesa el worker (siguiente archivo)
//
// NOTA: BullMQ trae su propia copia interna de ioredis, que TypeScript
// considera un tipo distinto al "Redis" que importamos en config/redis.ts,
// aunque en runtime sean compatibles. Casteamos a "any" solo en el punto
// de conexión para evitar ese falso conflicto de tipos sin perder
// tipado en el resto del archivo.
exports.audioQueue = new bullmq_1.Queue('audio-processing', {
    connection: redis_1.redis,
    defaultJobOptions: {
        attempts: 3, // Reintentos si falla
        backoff: {
            type: 'exponential',
            delay: 2000, // 2s, 4s, 8s entre reintentos
        },
        removeOnComplete: 100, // Guarda los últimos 100 trabajos completados
        removeOnFail: 50, // Guarda los últimos 50 fallidos para debug
    },
});
async function encolarAudio(job) {
    await exports.audioQueue.add('procesar-audio', job, {
        jobId: job.audioId, // Evita duplicados si el webhook llega dos veces
    });
    logger_1.logger.info(`Audio encolado: ${job.audioId} de ${job.telefono}`);
}
//# sourceMappingURL=audio.queue.js.map