"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generarReporteExcel = generarReporteExcel;
// backend/src/modules/reportes/excel.service.ts
const exceljs_1 = __importDefault(require("exceljs"));
const prisma_1 = require("../../config/prisma");
const logger_1 = require("../../utils/logger");
const cotizacion_service_1 = require("../cotizacion/cotizacion.service");
// ── Paleta consistente con el resto del sistema ───────────────────
const COLOR_TIERRA = 'FF3B2A1A';
const COLOR_PASTO = 'FF2D5A27';
const COLOR_TRIGO = 'FFC8A84B';
const COLOR_ALERTA = 'FF993C1D';
const COLOR_BLANCO = 'FFFFFFFF';
const COLOR_CABECERA = 'FFEAE4DA';
const ETIQUETAS_CATEGORIA = {
    SEMILLA: 'Semillas',
    FERTILIZACION: 'Fertilización',
    PROTECCION_CULTIVO: 'Protección de cultivo',
    COMBUSTIBLE: 'Combustible',
    LABOR_PROPIA: 'Labor propia',
    LABOR_CONTRATISTA: 'Contratistas',
    FLETE: 'Fletes',
    ANALISIS_SUELO: 'Análisis de suelo',
    GASTO_ESTRUCTURA: 'Gastos de estructura',
    OTRO: 'Otros',
};
async function generarReporteExcel(organizacionId) {
    logger_1.logger.info(`Generando reporte Excel para organización ${organizacionId}`);
    const organizacion = await prisma_1.prisma.organizacion.findUnique({ where: { id: organizacionId } });
    if (!organizacion)
        throw new Error('Organización no encontrada');
    const { promedio: cotizacionDolar } = await (0, cotizacion_service_1.obtenerCotizacionDolar)();
    const workbook = new exceljs_1.default.Workbook();
    workbook.creator = 'SIGAV';
    workbook.created = new Date();
    // ════════════════════════════════════════════════════════════════
    // HOJA 1 — RESUMEN
    // ════════════════════════════════════════════════════════════════
    const campanas = await prisma_1.prisma.campana.findMany({
        where: { fechaFin: null, lote: { campo: { organizacionId } } },
        include: {
            lote: { select: { nombre: true, hectareas: true } },
            costos: { select: { montoUsd: true } },
        },
    });
    const lotesData = campanas.map(c => {
        const costoTotal = c.costos.reduce((s, x) => s + x.montoUsd, 0);
        const costoHa = c.lote.hectareas > 0 ? costoTotal / c.lote.hectareas : 0;
        const desvio = c.presupuesto ? costoHa - c.presupuesto : null;
        return {
            lote: c.lote.nombre, campana: c.nombre, hectareas: c.lote.hectareas,
            costoTotal: Math.round(costoTotal * 100) / 100,
            costoHa: Math.round(costoHa * 100) / 100,
            presupuestoHa: c.presupuesto,
            desvioHa: desvio !== null ? Math.round(desvio * 100) / 100 : null,
        };
    });
    const totalHectareas = lotesData.reduce((s, l) => s + l.hectareas, 0);
    const totalCostoUsd = lotesData.reduce((s, l) => s + l.costoTotal, 0);
    const hojaResumen = workbook.addWorksheet('Resumen', {
        properties: { tabColor: { argb: COLOR_PASTO } },
    });
    hojaResumen.mergeCells('A1:E1');
    hojaResumen.getCell('A1').value = 'SIGAV — Reporte Ejecutivo';
    hojaResumen.getCell('A1').font = { bold: true, size: 16, color: { argb: COLOR_TIERRA } };
    hojaResumen.getCell('A2').value = organizacion.nombre;
    hojaResumen.getCell('A2').font = { size: 11, color: { argb: 'FF8A7A6A' } };
    hojaResumen.getCell('A3').value = `Generado: ${new Date().toLocaleString('es-AR')}`;
    hojaResumen.getCell('A3').font = { size: 9, color: { argb: 'FF8A7A6A' } };
    hojaResumen.getCell('A4').value = `Cotización USD oficial: $${cotizacionDolar}`;
    hojaResumen.getCell('A4').font = { size: 9, color: { argb: 'FF8A7A6A' } };
    // KPIs
    const kpis = [
        ['Hectáreas en campaña', totalHectareas],
        ['Inversión total (USD)', Math.round(totalCostoUsd * 100) / 100],
        ['Costo promedio / ha (USD)', totalHectareas > 0 ? Math.round((totalCostoUsd / totalHectareas) * 100) / 100 : 0],
        ['Lotes sobre presupuesto', lotesData.filter(l => l.desvioHa !== null && l.desvioHa > 0).length],
    ];
    kpis.forEach((kpi, i) => {
        const fila = 6 + i;
        hojaResumen.getCell(`A${fila}`).value = kpi[0];
        hojaResumen.getCell(`A${fila}`).font = { bold: true, size: 10 };
        hojaResumen.getCell(`B${fila}`).value = kpi[1];
        hojaResumen.getCell(`B${fila}`).font = { size: 12, color: { argb: COLOR_PASTO } };
    });
    hojaResumen.columns = [{ width: 30 }, { width: 18 }, { width: 4 }, { width: 4 }, { width: 4 }];
    // ════════════════════════════════════════════════════════════════
    // HOJA 2 — COSTOS POR LOTE
    // ════════════════════════════════════════════════════════════════
    const hojaLotes = workbook.addWorksheet('Costos por lote', {
        properties: { tabColor: { argb: COLOR_TRIGO } },
    });
    const encabezadosLotes = ['Lote', 'Campaña', 'Hectáreas', 'Costo total (USD)', 'Costo/ha (USD)', 'Presupuesto/ha (USD)', 'Desvío/ha (USD)'];
    hojaLotes.addRow(encabezadosLotes);
    estilarEncabezado(hojaLotes.getRow(1));
    lotesData.forEach(l => {
        const fila = hojaLotes.addRow([
            l.lote, l.campana, l.hectareas, l.costoTotal, l.costoHa, l.presupuestoHa ?? '—', l.desvioHa ?? '—',
        ]);
        // Colorear la celda de desvío según si está sobre o bajo presupuesto
        if (l.desvioHa !== null) {
            const celdaDesvio = fila.getCell(7);
            celdaDesvio.font = { color: { argb: l.desvioHa > 0 ? COLOR_ALERTA : COLOR_PASTO }, bold: true };
        }
    });
    hojaLotes.columns = [
        { width: 18 }, { width: 16 }, { width: 12 }, { width: 16 }, { width: 14 }, { width: 18 }, { width: 16 },
    ];
    aplicarFormatoNumerico(hojaLotes, [4, 5, 6, 7]);
    // ════════════════════════════════════════════════════════════════
    // HOJA 3 — ESTRUCTURA DE COSTOS
    // ════════════════════════════════════════════════════════════════
    const costosAgrupados = await prisma_1.prisma.costoLote.groupBy({
        by: ['categoriaGasto'],
        where: { campana: { lote: { campo: { organizacionId } }, fechaFin: null } },
        _sum: { montoUsd: true, montoArs: true },
        orderBy: { _sum: { montoUsd: 'desc' } },
    });
    const totalAgrupado = costosAgrupados.reduce((s, c) => s + (c._sum.montoUsd ?? 0), 0);
    const hojaEstructura = workbook.addWorksheet('Estructura de costos', {
        properties: { tabColor: { argb: COLOR_TIERRA } },
    });
    hojaEstructura.addRow(['Categoría', 'Monto (USD)', 'Monto (ARS)', '% del total']);
    estilarEncabezado(hojaEstructura.getRow(1));
    costosAgrupados.forEach(c => {
        const pct = totalAgrupado > 0 ? Math.round(((c._sum.montoUsd ?? 0) / totalAgrupado) * 10000) / 100 : 0;
        hojaEstructura.addRow([
            ETIQUETAS_CATEGORIA[c.categoriaGasto] ?? c.categoriaGasto,
            Math.round((c._sum.montoUsd ?? 0) * 100) / 100,
            Math.round((c._sum.montoArs ?? 0) * 100) / 100,
            pct / 100, // formato porcentaje nativo de Excel
        ]);
    });
    hojaEstructura.getColumn(4).numFmt = '0.0%';
    hojaEstructura.columns = [{ width: 26 }, { width: 16 }, { width: 18 }, { width: 12 }];
    aplicarFormatoNumerico(hojaEstructura, [2, 3]);
    // ════════════════════════════════════════════════════════════════
    // HOJA 4 — STOCK ACTUAL
    // ════════════════════════════════════════════════════════════════
    const stocks = await prisma_1.prisma.stockActual.findMany({
        where: { deposito: { organizacionId } },
        include: {
            insumo: { select: { nombre: true, categoria: true, unidad: true } },
            deposito: { select: { nombre: true } },
        },
        orderBy: { insumo: { nombre: 'asc' } },
    });
    const hojaStock = workbook.addWorksheet('Stock actual', {
        properties: { tabColor: { argb: COLOR_PASTO } },
    });
    hojaStock.addRow(['Insumo', 'Categoría', 'Cantidad', 'Unidad', 'Depósito', 'Costo unit. (USD)']);
    estilarEncabezado(hojaStock.getRow(1));
    stocks.forEach(s => {
        hojaStock.addRow([
            s.insumo.nombre, s.insumo.categoria, s.cantidad, s.insumo.unidad, s.deposito.nombre, s.costoUsd ?? '—',
        ]);
    });
    hojaStock.columns = [{ width: 20 }, { width: 22 }, { width: 12 }, { width: 12 }, { width: 18 }, { width: 16 }];
    aplicarFormatoNumerico(hojaStock, [3, 6]);
    // ════════════════════════════════════════════════════════════════
    // HOJA 5 — MOVIMIENTOS (historial completo, hoja "cruda" para análisis)
    // ════════════════════════════════════════════════════════════════
    const movimientos = await prisma_1.prisma.movimientoStock.findMany({
        where: { deposito: { organizacionId } },
        include: {
            insumo: { select: { nombre: true, unidad: true } },
            lote: { select: { nombre: true } },
            usuario: { select: { nombre: true } },
        },
        orderBy: { fechaRegistro: 'desc' },
        take: 500, // límite razonable para no generar archivos gigantes
    });
    const hojaMovimientos = workbook.addWorksheet('Movimientos', {
        properties: { tabColor: { argb: COLOR_TRIGO } },
    });
    hojaMovimientos.addRow(['Fecha', 'Tipo', 'Insumo', 'Cantidad', 'Unidad', 'Lote', 'Usuario', 'Precio unit. USD', 'Observaciones']);
    estilarEncabezado(hojaMovimientos.getRow(1));
    movimientos.forEach(m => {
        hojaMovimientos.addRow([
            m.fechaRegistro.toLocaleDateString('es-AR'),
            m.tipo,
            m.insumo.nombre,
            m.cantidad,
            m.insumo.unidad,
            m.lote?.nombre ?? '—',
            m.usuario.nombre,
            m.precioUnitarioUsd ?? '—',
            m.observaciones ?? '',
        ]);
    });
    hojaMovimientos.columns = [
        { width: 12 }, { width: 10 }, { width: 18 }, { width: 10 }, { width: 10 },
        { width: 14 }, { width: 14 }, { width: 14 }, { width: 30 },
    ];
    aplicarFormatoNumerico(hojaMovimientos, [4, 8]);
    const buffer = await workbook.xlsx.writeBuffer();
    logger_1.logger.info('Reporte Excel generado correctamente');
    return Buffer.from(buffer);
}
// ── Helpers de estilo ─────────────────────────────────────────────
function estilarEncabezado(fila) {
    fila.eachCell((celda) => {
        celda.font = { bold: true, color: { argb: COLOR_TIERRA }, size: 10 };
        celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_CABECERA } };
        celda.alignment = { vertical: 'middle' };
    });
    fila.height = 20;
}
function aplicarFormatoNumerico(hoja, columnas) {
    columnas.forEach(col => {
        hoja.getColumn(col).numFmt = '#,##0.00';
    });
}
//# sourceMappingURL=excel.service.js.map