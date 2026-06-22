"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.iniciarWorker = iniciarWorker;
const bullmq_1 = require("bullmq");
const redis_1 = require("../../config/redis");
const prisma_1 = require("../../config/prisma");
const logger_1 = require("../../utils/logger");
const whatsapp_service_1 = require("../whatsapp/whatsapp.service");
const gemini_service_1 = require("./gemini.service");
const resolver_service_1 = require("./resolver.service");
const cotizacion_service_1 = require("../cotizacion/cotizacion.service");
function iniciarWorker() {
    const worker = new bullmq_1.Worker('audio-processing', async (job) => procesarAudio(job.data), {
        connection: redis_1.redis, // Ver nota de tipos en audio.queue.ts
        concurrency: 3, // Procesar hasta 3 audios en paralelo
    });
    worker.on('completed', (job) => {
        logger_1.logger.info(`✅ Job completado: ${job.id}`);
    });
    worker.on('failed', (job, err) => {
        logger_1.logger.error(`❌ Job fallido: ${job?.id}`, err);
    });
    logger_1.logger.info('🎙️  Worker de audio iniciado');
    return worker;
}
// ── Flujo completo de procesamiento ──────────────────────────────
async function procesarAudio(job) {
    const { audioId, mediaId, telefono, usuarioId, organizacionId } = job;
    try {
        // PASO 1 — Descargar el audio desde Meta
        logger_1.logger.info(`[${audioId}] Descargando audio...`);
        await actualizarEstado(audioId, 'TRANSCRIBIENDO');
        const audioBuffer = await (0, whatsapp_service_1.descargarAudio)(mediaId);
        // PASO 2 — Transcribir y extraer entidades en una sola llamada a Gemini
        logger_1.logger.info(`[${audioId}] Procesando audio con Gemini...`);
        await actualizarEstado(audioId, 'EXTRAYENDO');
        const entidad = await (0, gemini_service_1.procesarAudioConGemini)(audioBuffer);
        await prisma_1.prisma.audioRegistro.update({
            where: { id: audioId },
            data: {
                transcripcion: entidad.transcripcion,
                entidadesJson: entidad,
            },
        });
        // PASO 3 — Procesar según el tipo detectado
        if (entidad.tipo === 'egreso_insumo' && entidad.confianza !== 'baja') {
            await procesarEgreso(entidad.datos, audioId, usuarioId, organizacionId, telefono);
            return;
        }
        if (entidad.tipo === 'consulta') {
            await (0, whatsapp_service_1.enviarMensaje)(telefono, entidad.mensajeConfirmacion);
            await actualizarEstado(audioId, 'COMPLETADO');
            return;
        }
        // Confianza baja o tipo desconocido — pedir confirmación al productor
        await actualizarEstado(audioId, 'VALIDANDO');
        await (0, whatsapp_service_1.enviarMensaje)(telefono, entidad.mensajeConfirmacion);
    }
    catch (error) {
        logger_1.logger.error(`[${audioId}] Error procesando audio:`, error);
        await prisma_1.prisma.audioRegistro.update({
            where: { id: audioId },
            data: {
                estadoProceso: 'ERROR',
                errorMensaje: error instanceof Error ? error.message : 'Error desconocido',
            },
        });
        await (0, whatsapp_service_1.enviarMensaje)(telefono, whatsapp_service_1.Mensajes.error);
        throw error; // Re-lanzar para que BullMQ reintente
    }
}
// ── Registrar un egreso de insumo ─────────────────────────────────
async function procesarEgreso(datos, audioId, usuarioId, organizacionId, telefono) {
    // Resolver lote
    const lote = await (0, resolver_service_1.resolverLote)(datos.lote, organizacionId);
    if (!lote) {
        await (0, whatsapp_service_1.enviarMensaje)(telefono, `❓ No encontré el lote *"${datos.lote}"*. ¿Cómo se llama exactamente?`);
        await actualizarEstado(audioId, 'VALIDANDO');
        return;
    }
    // Resolver insumo
    const insumo = await (0, resolver_service_1.resolverInsumo)(datos.insumo, organizacionId);
    if (!insumo) {
        await (0, whatsapp_service_1.enviarMensaje)(telefono, `❓ No encontré el insumo *"${datos.insumo}"* en el sistema. ¿Lo registraste antes?`);
        await actualizarEstado(audioId, 'VALIDANDO');
        return;
    }
    // Resolver depósito
    const deposito = await (0, resolver_service_1.resolverDepositoPrincipal)(organizacionId);
    if (!deposito) {
        await (0, whatsapp_service_1.enviarMensaje)(telefono, '❌ No hay depósitos configurados. Contactá al administrador.');
        await actualizarEstado(audioId, 'ERROR');
        return;
    }
    // Verificar stock disponible
    const { ok, disponible } = await (0, resolver_service_1.validarStock)(insumo.id, deposito.id, datos.cantidad);
    if (!ok) {
        await (0, whatsapp_service_1.enviarMensaje)(telefono, `⚠️ Stock insuficiente de *${insumo.nombre}*. Disponible: ${disponible} ${insumo.unidad.toLowerCase()}. ¿Querés registrarlo igual?`);
        await actualizarEstado(audioId, 'VALIDANDO');
        return;
    }
    // Campaña activa del lote
    const campana = await (0, resolver_service_1.resolverCampanaActiva)(lote.id);
    // Buscar el último precio de compra registrado para este insumo en este depósito
    const stockActual = await prisma_1.prisma.stockActual.findUnique({
        where: { insumoId_depositoId: { insumoId: insumo.id, depositoId: deposito.id } },
    });
    // Cotización del dólar del día (cacheada 5 min en Redis)
    const { promedio: cotizacionDolar } = await (0, cotizacion_service_1.obtenerCotizacionDolar)();
    // Costo del movimiento: precio unitario (USD si está cargado, sino convertimos ARS) × cantidad
    let precioUnitarioUsd = stockActual?.costoUsd ?? null;
    if (!precioUnitarioUsd && stockActual?.costoArs) {
        precioUnitarioUsd = stockActual.costoArs / cotizacionDolar;
    }
    // Si nunca se cargó precio de compra para este insumo, el costo queda en 0
    // y se loguea la advertencia — no podemos inventar un precio.
    if (!precioUnitarioUsd) {
        logger_1.logger.warn(`Sin precio de compra registrado para ${insumo.nombre} — costo imputado en USD 0`);
    }
    const montoUsd = Math.round((precioUnitarioUsd ?? 0) * datos.cantidad * 100) / 100;
    const montoArs = Math.round(montoUsd * cotizacionDolar * 100) / 100;
    // Registrar todo en una transacción de DB
    await prisma_1.prisma.$transaction(async (tx) => {
        // 1. Movimiento de stock
        const movimiento = await tx.movimientoStock.create({
            data: {
                tipo: 'EGRESO',
                cantidad: datos.cantidad,
                insumoId: insumo.id,
                depositoId: deposito.id,
                loteId: lote.id,
                campanaId: campana?.id,
                usuarioId,
                audioId,
                observaciones: datos.laborRealizada,
                fechaLabor: datos.fecha ? new Date(datos.fecha) : new Date(),
                precioUnitarioUsd: precioUnitarioUsd ?? undefined,
                cotizacionUsd: cotizacionDolar,
            },
        });
        // 2. Actualizar stock actual
        await tx.stockActual.upsert({
            where: { insumoId_depositoId: { insumoId: insumo.id, depositoId: deposito.id } },
            update: { cantidad: { decrement: datos.cantidad } },
            create: {
                insumoId: insumo.id,
                depositoId: deposito.id,
                cantidad: -datos.cantidad, // Negativo = deuda de carga
            },
        });
        // 3. Costo al lote (si hay campaña activa)
        if (campana) {
            await tx.costoLote.create({
                data: {
                    campanaId: campana.id,
                    movimientoId: movimiento.id,
                    categoriaGasto: mapearCategoria(insumo.categoria),
                    descripcion: `${datos.laborRealizada} — ${datos.cantidad} ${insumo.unidad.toLowerCase()} de ${insumo.nombre}`,
                    montoUsd,
                    montoArs,
                },
            });
        }
        // 4. Marcar audio como completado
        await tx.audioRegistro.update({
            where: { id: audioId },
            data: { estadoProceso: 'COMPLETADO', procesadoEn: new Date() },
        });
    });
    // Confirmar al productor
    const stockRestante = disponible - datos.cantidad;
    await (0, whatsapp_service_1.enviarMensaje)(telefono, `✅ Registrado: *${datos.cantidad} ${insumo.unidad.toLowerCase()}* de *${insumo.nombre}* en *${lote.nombre}*.\n` +
        `📦 Stock restante: ${stockRestante} ${insumo.unidad.toLowerCase()}`);
    logger_1.logger.info(`Egreso registrado — lote: ${lote.nombre}, insumo: ${insumo.nombre}, cantidad: ${datos.cantidad}`);
}
// ── Helpers ───────────────────────────────────────────────────────
async function actualizarEstado(audioId, estado) {
    await prisma_1.prisma.audioRegistro.update({
        where: { id: audioId },
        data: { estadoProceso: estado },
    });
}
function mapearCategoria(categoriaInsumo) {
    const mapa = {
        'COMBUSTIBLE': 'COMBUSTIBLE',
        'AGROQUIMICO_HERBICIDA': 'PROTECCION_CULTIVO',
        'AGROQUIMICO_INSECTICIDA': 'PROTECCION_CULTIVO',
        'AGROQUIMICO_FUNGICIDA': 'PROTECCION_CULTIVO',
        'FERTILIZANTE': 'FERTILIZACION',
        'SEMILLA': 'SEMILLA',
    };
    return mapa[categoriaInsumo] ?? 'OTRO';
}
//# sourceMappingURL=audio.worker.js.map