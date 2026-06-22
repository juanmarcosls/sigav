"use strict";
// backend/src/modules/ia/gemini.service.ts
//
// Reemplaza a whisper.service.ts + claude.service.ts.
// Gemini procesa el audio directamente (multimodal) y devuelve, en una
// sola llamada, tanto la transcripción como las entidades extraídas.
// Usa el free tier de Google AI Studio — sin tarjeta, sin vencimiento.
Object.defineProperty(exports, "__esModule", { value: true });
exports.procesarAudioConGemini = procesarAudioConGemini;
exports.consultarGemini = consultarGemini;
const generative_ai_1 = require("@google/generative-ai");
const env_1 = require("../../config/env");
const logger_1 = require("../../utils/logger");
const prompts_1 = require("./prompts");
const genAI = new generative_ai_1.GoogleGenerativeAI(env_1.env.GEMINI_API_KEY);
// gemini-2.0-flash-exp soporta audio nativo y tiene el free tier más generoso
const MODEL = 'gemini-2.0-flash';
async function procesarAudioConGemini(audioBuffer, mimeType = 'audio/ogg') {
    logger_1.logger.debug('Enviando audio a Gemini para transcripción + extracción...');
    const model = genAI.getGenerativeModel({
        model: MODEL,
        systemInstruction: prompts_1.SYSTEM_PROMPT_EXTRACCION,
        generationConfig: {
            responseMimeType: 'application/json', // Fuerza salida JSON válida
            temperature: 0.2, // Baja temperatura — queremos extracción precisa, no creativa
        },
    });
    const audioBase64 = audioBuffer.toString('base64');
    const result = await model.generateContent([
        {
            inlineData: {
                mimeType,
                data: audioBase64,
            },
        },
        { text: 'Procesá este audio según las instrucciones del sistema.' },
    ]);
    const texto = result.response.text();
    let entidad;
    try {
        entidad = JSON.parse(texto);
    }
    catch (error) {
        logger_1.logger.error('Gemini devolvió JSON inválido:', texto);
        throw new Error('No se pudo interpretar la respuesta de la IA');
    }
    logger_1.logger.info(`Gemini procesó audio — tipo: ${entidad.tipo}, confianza: ${entidad.confianza}, ` +
        `transcripción: "${entidad.transcripcion?.substring(0, 80)}..."`);
    return entidad;
}
// ── Función auxiliar para consultas de texto (sin audio) ──────────
// Se usa cuando el productor escribe en vez de mandar audio, o para
// responder preguntas tipo "¿cuánto gasoil me queda?"
async function consultarGemini(prompt) {
    const model = genAI.getGenerativeModel({ model: MODEL });
    const result = await model.generateContent(prompt);
    return result.response.text();
}
//# sourceMappingURL=gemini.service.js.map