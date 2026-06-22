"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generarReportePdf = generarReportePdf;
// backend/src/modules/reportes/reporte.service.ts
const puppeteer_1 = __importDefault(require("puppeteer"));
const prisma_1 = require("../../config/prisma");
const logger_1 = require("../../utils/logger");
const reporte_template_1 = require("./reporte.template");
const cotizacion_service_1 = require("../cotizacion/cotizacion.service");
async function generarReportePdf(organizacionId) {
    logger_1.logger.info(`Generando reporte PDF para organización ${organizacionId}`);
    // ── 1. Recolectar los mismos datos que usa el dashboard ─────────
    const organizacion = await prisma_1.prisma.organizacion.findUnique({ where: { id: organizacionId } });
    if (!organizacion)
        throw new Error('Organización no encontrada');
    const campanas = await prisma_1.prisma.campana.findMany({
        where: { fechaFin: null, lote: { campo: { organizacionId } } },
        include: {
            lote: { select: { nombre: true, hectareas: true } },
            costos: { select: { montoUsd: true, categoriaGasto: true } },
        },
    });
    const lotes = campanas.map(c => {
        const costoTotal = c.costos.reduce((s, x) => s + x.montoUsd, 0);
        const costoHa = c.lote.hectareas > 0 ? costoTotal / c.lote.hectareas : 0;
        const desvio = c.presupuesto ? costoHa - c.presupuesto : null;
        return {
            lote: c.lote.nombre,
            hectareas: c.lote.hectareas,
            campana: c.nombre,
            costoUsdHa: Math.round(costoHa * 100) / 100,
            presupuestoHa: c.presupuesto,
            desvioUsdHa: desvio !== null ? Math.round(desvio * 100) / 100 : null,
            alerta: desvio !== null && desvio > 0,
        };
    });
    const totalHectareas = lotes.reduce((s, l) => s + l.hectareas, 0);
    const totalCostoUsd = campanas.reduce((s, c) => s + c.costos.reduce((s2, x) => s2 + x.montoUsd, 0), 0);
    const costoPromedioHa = totalHectareas > 0 ? Math.round((totalCostoUsd / totalHectareas) * 100) / 100 : 0;
    // Estructura de costos por categoría
    const costosAgrupados = await prisma_1.prisma.costoLote.groupBy({
        by: ['categoriaGasto'],
        where: { campana: { lote: { campo: { organizacionId } }, fechaFin: null } },
        _sum: { montoUsd: true },
        orderBy: { _sum: { montoUsd: 'desc' } },
    });
    const totalAgrupado = costosAgrupados.reduce((s, c) => s + (c._sum.montoUsd ?? 0), 0);
    const estructuraCostos = costosAgrupados.map(c => ({
        categoria: c.categoriaGasto,
        montoUsd: Math.round((c._sum.montoUsd ?? 0) * 100) / 100,
        porcentaje: totalAgrupado > 0 ? Math.round(((c._sum.montoUsd ?? 0) / totalAgrupado) * 10000) / 100 : 0,
    }));
    // Alertas de stock
    const stockBajo = await prisma_1.prisma.stockActual.findMany({
        where: { deposito: { organizacionId }, cantidad: { lte: 100 } },
        include: { insumo: { select: { nombre: true, unidad: true } } },
        take: 8,
    });
    const alertasStock = stockBajo.map(s => ({
        insumo: s.insumo.nombre,
        cantidad: s.cantidad,
        unidad: s.insumo.unidad,
        severidad: s.cantidad <= 20 ? 'critico' : 'bajo',
    }));
    // ── 2. Renderizar el HTML con los datos ──────────────────────────
    const { promedio: cotizacionDolar } = await (0, cotizacion_service_1.obtenerCotizacionDolar)();
    const html = (0, reporte_template_1.generarHtmlReporte)({
        organizacion: organizacion.nombre,
        fechaGeneracion: new Date().toLocaleString('es-AR', { dateStyle: 'long', timeStyle: 'short' }),
        totalHectareas,
        totalCostoUsd,
        costoPromedioHa,
        cotizacionDolar,
        estructuraCostos,
        lotes,
        alertasStock,
    });
    // ── 3. Convertir HTML a PDF con Puppeteer ────────────────────────
    const browser = await puppeteer_1.default.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox'], // necesario en muchos entornos Linux/cloud
    });
    try {
        const page = await browser.newPage();
        await page.setContent(html, { waitUntil: 'networkidle0' });
        const pdfBuffer = await page.pdf({
            format: 'A4',
            printBackground: true,
            margin: { top: '0px', bottom: '0px', left: '0px', right: '0px' },
        });
        logger_1.logger.info('Reporte PDF generado correctamente');
        return Buffer.from(pdfBuffer);
    }
    finally {
        await browser.close();
    }
}
//# sourceMappingURL=reporte.service.js.map