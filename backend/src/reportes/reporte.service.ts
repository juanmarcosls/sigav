// backend/src/modules/reportes/reporte.service.ts
import puppeteer from 'puppeteer'
import { prisma } from '../../src/config/prisma'
import { logger } from '../../src/utils/logger'
import { generarHtmlReporte } from './reporte.template'
import { obtenerCotizacionDolar } from '../modules/cotizacion/cotizacion.service'

export async function generarReportePdf(organizacionId: string): Promise<Buffer> {
  logger.info(`Generando reporte PDF para organización ${organizacionId}`)

  // ── 1. Recolectar los mismos datos que usa el dashboard ─────────
  const organizacion = await prisma.organizacion.findUnique({ where: { id: organizacionId } })
  if (!organizacion) throw new Error('Organización no encontrada')

  const campanas = await prisma.campana.findMany({
    where:   { fechaFin: null, lote: { campo: { organizacionId } } },
    include: {
      lote:   { select: { nombre: true, hectareas: true } },
      costos: { select: { montoUsd: true, categoriaGasto: true } },
    },
  })

  const lotes = campanas.map(c => {
    const costoTotal = c.costos.reduce((s, x) => s + x.montoUsd, 0)
    const costoHa     = c.lote.hectareas > 0 ? costoTotal / c.lote.hectareas : 0
    const desvio      = c.presupuesto ? costoHa - c.presupuesto : null
    return {
      lote:          c.lote.nombre,
      hectareas:     c.lote.hectareas,
      campana:       c.nombre,
      costoUsdHa:    Math.round(costoHa * 100) / 100,
      presupuestoHa: c.presupuesto,
      desvioUsdHa:   desvio !== null ? Math.round(desvio * 100) / 100 : null,
      alerta:        desvio !== null && desvio > 0,
    }
  })

  const totalHectareas  = lotes.reduce((s, l) => s + l.hectareas, 0)
  const totalCostoUsd   = campanas.reduce((s, c) => s + c.costos.reduce((s2, x) => s2 + x.montoUsd, 0), 0)
  const costoPromedioHa = totalHectareas > 0 ? Math.round((totalCostoUsd / totalHectareas) * 100) / 100 : 0

  // Estructura de costos por categoría
  const costosAgrupados = await prisma.costoLote.groupBy({
    by:    ['categoriaGasto'],
    where: { campana: { lote: { campo: { organizacionId } }, fechaFin: null } },
    _sum:  { montoUsd: true },
    orderBy: { _sum: { montoUsd: 'desc' } },
  })
  const totalAgrupado = costosAgrupados.reduce((s, c) => s + (c._sum.montoUsd ?? 0), 0)
  const estructuraCostos = costosAgrupados.map(c => ({
    categoria:  c.categoriaGasto,
    montoUsd:   Math.round((c._sum.montoUsd ?? 0) * 100) / 100,
    porcentaje: totalAgrupado > 0 ? Math.round(((c._sum.montoUsd ?? 0) / totalAgrupado) * 10000) / 100 : 0,
  }))

  // Alertas de stock
  const stockBajo = await prisma.stockActual.findMany({
    where:   { deposito: { organizacionId }, cantidad: { lte: 100 } },
    include: { insumo: { select: { nombre: true, unidad: true } } },
    take:    8,
  })
  const alertasStock = stockBajo.map(s => ({
    insumo:    s.insumo.nombre,
    cantidad:  s.cantidad,
    unidad:    s.insumo.unidad,
    severidad: s.cantidad <= 20 ? 'critico' : 'bajo',
  }))

  // ── 2. Renderizar el HTML con los datos ──────────────────────────
  const { promedio: cotizacionDolar } = await obtenerCotizacionDolar()

  const html = generarHtmlReporte({
    organizacion:     organizacion.nombre,
    fechaGeneracion:  new Date().toLocaleString('es-AR', { dateStyle: 'long', timeStyle: 'short' }),
    totalHectareas,
    totalCostoUsd,
    costoPromedioHa,
    cotizacionDolar,
    estructuraCostos,
    lotes,
    alertasStock,
  })

  // ── 3. Convertir HTML a PDF con Puppeteer ────────────────────────
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'], // necesario en muchos entornos Linux/cloud
  })

  try {
    const page = await browser.newPage()
    await page.setContent(html, { waitUntil: 'networkidle0' })

    const pdfBuffer = await page.pdf({
      format:      'A4',
      printBackground: true,
      margin: { top: '0px', bottom: '0px', left: '0px', right: '0px' },
    })

    logger.info('Reporte PDF generado correctamente')
    return Buffer.from(pdfBuffer)

  } finally {
    await browser.close()
  }
}
