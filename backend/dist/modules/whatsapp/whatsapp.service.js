"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Mensajes = void 0;
exports.enviarMensaje = enviarMensaje;
exports.descargarAudio = descargarAudio;
const env_1 = require("../../config/env");
const logger_1 = require("../../utils/logger");
const WA_API_URL = 'https://graph.facebook.com/v19.0';
// ── Enviar mensaje de texto al productor ──────────────────────────
async function enviarMensaje(telefono, texto) {
    if (!env_1.env.WHATSAPP_TOKEN || !env_1.env.WHATSAPP_PHONE_NUMBER_ID) {
        // En desarrollo sin credenciales, sólo logueamos
        logger_1.logger.debug(`[WA Mock] → ${telefono}: ${texto}`);
        return;
    }
    try {
        const res = await fetch(`${WA_API_URL}/${env_1.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${env_1.env.WHATSAPP_TOKEN}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                messaging_product: 'whatsapp',
                to: telefono,
                type: 'text',
                text: { body: texto },
            }),
        });
        if (!res.ok) {
            const error = await res.json();
            logger_1.logger.error('Error enviando mensaje WA:', error);
        }
    }
    catch (error) {
        logger_1.logger.error('Error de red al enviar mensaje WA:', error);
    }
}
// ── Descargar el audio desde los servidores de Meta ───────────────
async function descargarAudio(mediaId) {
    if (!env_1.env.WHATSAPP_TOKEN) {
        throw new Error('WHATSAPP_TOKEN no configurado');
    }
    // Paso 1: obtener la URL del archivo
    const metaRes = await fetch(`${WA_API_URL}/${mediaId}`, {
        headers: { 'Authorization': `Bearer ${env_1.env.WHATSAPP_TOKEN}` },
    });
    if (!metaRes.ok) {
        throw new Error(`No se pudo obtener URL del audio: ${metaRes.status}`);
    }
    const { url } = await metaRes.json();
    // Paso 2: descargar el contenido binario
    const audioRes = await fetch(url, {
        headers: { 'Authorization': `Bearer ${env_1.env.WHATSAPP_TOKEN}` },
    });
    if (!audioRes.ok) {
        throw new Error(`No se pudo descargar el audio: ${audioRes.status}`);
    }
    const buffer = await audioRes.arrayBuffer();
    return Buffer.from(buffer);
}
// ── Mensajes predefinidos ─────────────────────────────────────────
exports.Mensajes = {
    recibido: '⏳ Recibí tu audio, lo estoy procesando...',
    error: '❌ Hubo un problema procesando tu mensaje. Intentá de nuevo.',
    noRegistrado: '❌ Tu número no está registrado en el sistema. Contactá al administrador.',
    bienvenida: (nombre) => `👋 ¡Hola ${nombre}! Mandame un audio con lo que hiciste en el campo y lo registro automáticamente.`,
};
//# sourceMappingURL=whatsapp.service.js.map