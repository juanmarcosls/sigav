// backend/src/modules/cotizacion/cotizacion.service.ts
//
// Usamos la API pública y gratuita de DolarAPI (Argentina) para traer
// la cotización del dólar oficial. Cacheamos en Redis 5 minutos para
// no golpear la API en cada movimiento de stock.

import { redis } from '../../config/redis'
import { logger } from '../../utils/logger'

const CACHE_KEY = 'cotizacion:dolar:oficial'
const CACHE_TTL_SEGUNDOS = 300 // 5 minutos

interface CotizacionDolar {
  compra: number
  venta:  number
  promedio: number
  fecha:  string
}

// Valor de emergencia si la API externa falla y no hay nada en cache.
// Hay que actualizarlo de vez en cuando a mano si se usa por mucho tiempo.
const FALLBACK: CotizacionDolar = {
  compra: 1300, venta: 1340, promedio: 1320, fecha: 'fallback',
}

export async function obtenerCotizacionDolar(): Promise<CotizacionDolar> {
  // 1. Intentar desde cache
  try {
    const cacheado = await redis.get(CACHE_KEY)
    if (cacheado) return JSON.parse(cacheado)
  } catch (e) {
    logger.warn('No se pudo leer cache de cotización', e)
  }

  // 2. Pedir a la API externa
  try {
    const res = await fetch('https://dolarapi.com/v1/dolares/oficial')
    if (!res.ok) throw new Error(`HTTP ${res.status}`)

    const data = await res.json() as { compra: number; venta: number; fechaActualizacion: string }

    const cotizacion: CotizacionDolar = {
      compra:   data.compra,
      venta:    data.venta,
      promedio: Math.round(((data.compra + data.venta) / 2) * 100) / 100,
      fecha:    data.fechaActualizacion,
    }

    // 3. Guardar en cache
    await redis.set(CACHE_KEY, JSON.stringify(cotizacion), 'EX', CACHE_TTL_SEGUNDOS)

    return cotizacion

  } catch (error) {
    logger.error('Error obteniendo cotización del dólar, usando fallback', error)
    return FALLBACK
  }
}

// ── Convertir un monto en ARS a USD usando la cotización actual ───
export async function arsToUsd(montoArs: number): Promise<{ usd: number; cotizacion: number }> {
  const { promedio } = await obtenerCotizacionDolar()
  return {
    usd:        Math.round((montoArs / promedio) * 100) / 100,
    cotizacion: promedio,
  }
}
