// backend/src/modules/resumen-stocks/resumen-stocks.routes.ts
//
// Tablero consolidado de los 4 stocks (Insumos, Granos, Hacienda,
// Combustible). No agrega tablas nuevas -- solo agrega y valoriza
// lo que ya existe en cada modulo.
//
// Nota: el combustible se muestra como categoria aparte, aunque
// tecnicamente es un Insumo mas (categoria COMBUSTIBLE) -- por eso
// se excluye de "Insumos" acá para no contarlo dos veces, igual que
// hace tu Excel con sus hojas separadas.

import { FastifyInstance } from 'fastify'
import { prisma } from '../../config/prisma'

export async function resumenStocksRoutes(app: FastifyInstance) {
  const auth = { onRequest: [app.authenticate] }

  app.get('/', auth, async (request, reply) => {
    const { organizacionId } = request.user as any

    const [stockInsumos, stockGranos, stockHacienda, tanques] = await Promise.all([
      prisma.stockActual.findMany({
        where:   { deposito: { organizacionId }, insumo: { categoria: { not: 'COMBUSTIBLE' } } },
        include: { insumo: { select: { nombre: true, unidad: true } } },
      }),
      prisma.stockGrano.findMany({
        where: { deposito: { organizacionId } },
      }),
      prisma.stockHacienda.findMany({
        where: { organizacionId },
      }),
      prisma.deposito.findMany({
        where:   { organizacionId, tipo: 'TANQUE_COMBUSTIBLE' },
        include: { stocks: { where: { insumo: { categoria: 'COMBUSTIBLE' } } } },
      }),
    ])

    // ── Insumos (sin combustible) ──────────────────────────────
    const itemsConStock = stockInsumos.filter(s => s.cantidad > 0).length
    const alertasInsumos = stockInsumos.filter(s => s.cantidad <= 100)
    const valorInsumosUsd = stockInsumos.reduce(
      (sum, s) => sum + (s.costoUsd ? s.costoUsd * s.cantidad : 0), 0
    )

    // ── Granos ───────────────────────────────────────────────────
    const toneladasTotales = stockGranos.reduce((sum, s) => sum + s.toneladas, 0)
    const valorGranosUsd = stockGranos.reduce(
      (sum, s) => sum + (s.precioReferUsd ? s.toneladas * s.precioReferUsd : 0), 0
    )

    // ── Hacienda ─────────────────────────────────────────────────
    const cabezasTotales = stockHacienda.reduce((sum, s) => sum + s.cantidad, 0)
    const valorHaciendaUsd = stockHacienda.reduce((sum, s) => {
      const kg = s.pesoPromedioKg ? s.cantidad * s.pesoPromedioKg : 0
      return sum + (s.precioReferUsdKg ? kg * s.precioReferUsdKg : 0)
    }, 0)

    // ── Combustible ────────────────────────────────────────────
    let litrosTotales = 0
    let valorCombustibleUsd = 0
    let tanquesBajos = 0
    for (const t of tanques) {
      const litrosTanque = t.stocks.reduce((sum, s) => sum + s.cantidad, 0)
      litrosTotales += litrosTanque
      valorCombustibleUsd += t.stocks.reduce((sum, s) => sum + (s.costoUsd ? s.costoUsd * s.cantidad : 0), 0)
      if (t.capacidadLitros && (litrosTanque / t.capacidadLitros) * 100 < 20) tanquesBajos++
    }

    const valorTotalGeneralUsd = valorInsumosUsd + valorGranosUsd + valorHaciendaUsd + valorCombustibleUsd
    const totalAlertas = alertasInsumos.length + tanquesBajos

    return reply.send({
      valorTotalGeneralUsd: Math.round(valorTotalGeneralUsd * 100) / 100,
      totalAlertas,
      insumos: {
        itemsConStock,
        valorTotalUsd: Math.round(valorInsumosUsd * 100) / 100,
        alertas: alertasInsumos.map(s => ({
          nombre:   s.insumo.nombre,
          cantidad: s.cantidad,
          unidad:   s.insumo.unidad,
        })),
      },
      granos: {
        toneladasTotales: Math.round(toneladasTotales * 100) / 100,
        valorTotalUsd:    Math.round(valorGranosUsd * 100) / 100,
      },
      hacienda: {
        cabezasTotales,
        valorTotalUsd: Math.round(valorHaciendaUsd * 100) / 100,
      },
      combustible: {
        litrosTotales:  Math.round(litrosTotales * 10) / 10,
        valorTotalUsd:  Math.round(valorCombustibleUsd * 100) / 100,
        tanquesBajos,
      },
    })
  })
}
