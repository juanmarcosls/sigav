// backend/src/modules/ia/gemini.service.ts
//
// Ahora usa Groq (llama-3.3-70b) para extracción de entidades.
// Gemini fue reemplazado completamente — todo con Groq, sin límites diarios.
//
// MODIFICADO: la normalización de "raw -> datos" ahora depende del
// tipo de entidad, porque egreso_insumo/ingreso_compra, movimiento_grano
// y movimiento_hacienda tienen formas de "datos" completamente distintas.

import Groq from 'groq-sdk'
import { env } from '../../config/env'
import { logger } from '../../utils/logger'
import { SYSTEM_PROMPT_EXTRACCION, EntidadExtraida } from './prompts'
import { transcribirAudioConGroq } from './groq.service'

const groq = new Groq({ apiKey: env.GROQ_API_KEY })

const MODEL_TEXTO = 'llama-3.3-70b-versatile'

// ── Extraer entidades desde texto transcripto ─────────────────────
export async function extraerEntidadesDeTexto(transcripcion: string): Promise<EntidadExtraida> {
  logger.debug(`Extrayendo entidades de: "${transcripcion.substring(0, 80)}..."`)

  const completion = await groq.chat.completions.create({
    model: MODEL_TEXTO,
    messages: [
      {
        role:    'system',
        content: SYSTEM_PROMPT_EXTRACCION,
      },
      {
        role:    'user',
        content: `Transcripción del audio del productor: "${transcripcion}"\n\nExtrae la información estructurada. Respondé ÚNICAMENTE con JSON válido, sin texto adicional.`,
      },
    ],
    temperature:     0.1,
    response_format: { type: 'json_object' }, // Fuerza salida JSON válida
  })

  const texto = completion.choices[0]?.message?.content ?? ''

  let entidad: EntidadExtraida
  try {
    const raw = JSON.parse(texto)
    // Groq Llama devuelve los datos a nivel raíz (no anidados en "datos")
    // en algunas respuestas. Normalizamos para que siempre tenga la
    // estructura esperada, según el tipo de entidad detectado.
    entidad = {
      transcripcion:        raw.transcripcion ?? transcripcion,
      tipo:                 raw.tipo ?? 'desconocido',
      confianza:            raw.confianza ?? raw.niveles_de_confianza ?? 'media',
      requiereConfirmacion: raw.requiereConfirmacion ?? false,
      mensajeConfirmacion:  raw.mensajeConfirmacion ?? '¿Podés confirmar los datos?',
      advertencias:         raw.advertencias ?? [],
      datos:                raw.datos ?? construirDatosDesdeRaiz(raw),
    }
  } catch {
    logger.error('Groq devolvió JSON inválido:', texto)
    throw new Error('No se pudo interpretar la respuesta de la IA')
  }
  return entidad
}

// Cuando Groq no anida los campos en "datos", los reconstruimos según
// el tipo. Si el tipo no matchea ninguno de los conocidos, mantenemos
// el fallback original (insumo) para no romper el comportamiento previo.
function construirDatosDesdeRaiz(raw: any): any {
  if (raw.tipo === 'movimiento_grano') {
    return {
      cultivo:        raw.cultivo,
      tipoMovimiento: raw.tipoMovimiento ?? raw.tipo_movimiento,
      toneladas:      raw.toneladas ?? raw.cantidad_total ?? raw.cantidad,
      deposito:       raw.deposito ?? raw.silo,
      humedad:        raw.humedad,
      documento:      raw.documento,
      precioTon:      raw.precioTon ?? raw.precio_ton ?? raw.precio,
      moneda:         raw.moneda,
      fecha:          raw.fecha,
    }
  }

  if (raw.tipo === 'movimiento_hacienda') {
    return {
      categoria:      raw.categoria,
      tipoMovimiento: raw.tipoMovimiento ?? raw.tipo_movimiento,
      cantidad:       raw.cantidad ?? raw.cantidad_total,
      pesoPromedioKg: raw.pesoPromedioKg ?? raw.peso_promedio_kg ?? raw.peso,
      documento:      raw.documento,
      fecha:          raw.fecha,
    }
  }

  // Fallback original — pensado para egreso_insumo / ingreso_compra
  return {
    insumo:         raw.insumo,
    cantidad:       raw.cantidad_total ?? raw.cantidad,
    unidad:         raw.unidad,
    lote:           raw.lote,
    laborRealizada: raw.laborRealizada ?? raw.labor ?? 'Aplicación',
    dosis:          raw.dosis,
    hectareas:      raw.hectareas,
    fecha:          raw.fecha,
  }
}

// ── Compatibilidad con el worker de WhatsApp ──────────────────────
export async function procesarAudioConGemini(
  audioBuffer: Buffer,
  mimeType = 'audio/ogg'
): Promise<EntidadExtraida> {
  logger.info('Transcribiendo con Groq (Whisper)...')
  const transcripcion = await transcribirAudioConGroq(audioBuffer, mimeType)

  logger.info('Extrayendo entidades con Groq (Llama)...')
  return extraerEntidadesDeTexto(transcripcion)
}

// ── Consultas de texto libre ──────────────────────────────────────
export async function consultarGemini(prompt: string): Promise<string> {
  const completion = await groq.chat.completions.create({
    model:    MODEL_TEXTO,
    messages: [{ role: 'user', content: prompt }],
  })
  return completion.choices[0]?.message?.content ?? ''
}
