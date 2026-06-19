// backend/src/modules/reportes/reporte.template.ts
//
// Genera el HTML que después Puppeteer convierte a PDF.
// Reutiliza la misma paleta e identidad visual del dashboard web.

interface DatosReporte {
  organizacion: string
  fechaGeneracion: string
  totalHectareas: number
  totalCostoUsd: number
  costoPromedioHa: number
  cotizacionDolar: number
  estructuraCostos: { categoria: string; montoUsd: number; porcentaje: number }[]
  lotes: {
    lote: string
    hectareas: number
    campana: string
    costoUsdHa: number
    presupuestoHa: number | null
    desvioUsdHa: number | null
    alerta: boolean
  }[]
  alertasStock: { insumo: string; cantidad: number; unidad: string; severidad: string }[]
}

const ETIQUETAS_CATEGORIA: Record<string, string> = {
  SEMILLA:             'Semillas',
  FERTILIZACION:       'Fertilización',
  PROTECCION_CULTIVO:  'Protección de cultivo',
  COMBUSTIBLE:         'Combustible',
  LABOR_PROPIA:        'Labor propia',
  LABOR_CONTRATISTA:   'Contratistas',
  FLETE:               'Fletes',
  ANALISIS_SUELO:      'Análisis de suelo',
  GASTO_ESTRUCTURA:    'Gastos de estructura',
  OTRO:                'Otros',
}

export function generarHtmlReporte(d: DatosReporte): string {
  return `
<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<style>
  @page { margin: 28px 36px; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: 'Helvetica', 'Arial', sans-serif;
    color: #1A1A1A;
    font-size: 12px;
    line-height: 1.5;
  }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    border-bottom: 3px solid #3B2A1A;
    padding-bottom: 14px;
    margin-bottom: 20px;
  }
  .header h1 {
    font-size: 22px;
    font-weight: 800;
    color: #3B2A1A;
    letter-spacing: -0.5px;
  }
  .header .sub {
    font-size: 10px;
    color: #C8A84B;
    letter-spacing: 1.5px;
    text-transform: uppercase;
    margin-top: 2px;
  }
  .header .meta {
    text-align: right;
    font-size: 10px;
    color: #8A7A6A;
  }
  .header .meta strong { color: #1A1A1A; font-size: 12px; }

  .kpis {
    display: flex;
    gap: 12px;
    margin-bottom: 22px;
  }
  .kpi {
    flex: 1;
    border: 1px solid #D4CCBF;
    border-radius: 6px;
    padding: 12px 14px;
  }
  .kpi .label {
    font-size: 9px;
    text-transform: uppercase;
    letter-spacing: 0.8px;
    color: #8A7A6A;
    margin-bottom: 6px;
  }
  .kpi .valor {
    font-size: 20px;
    font-weight: 700;
    color: #3B2A1A;
  }

  .seccion { margin-bottom: 22px; }
  .seccion-titulo {
    font-size: 13px;
    font-weight: 700;
    color: #3B2A1A;
    margin-bottom: 10px;
    padding-bottom: 6px;
    border-bottom: 1px solid #D4CCBF;
  }

  table { width: 100%; border-collapse: collapse; }
  th {
    font-size: 9px;
    text-transform: uppercase;
    letter-spacing: 0.6px;
    color: #8A7A6A;
    text-align: left;
    padding: 6px 8px;
    border-bottom: 2px solid #D4CCBF;
  }
  td {
    font-size: 11px;
    padding: 7px 8px;
    border-bottom: 1px solid #EAE4DA;
  }
  .num { font-family: 'Courier New', monospace; }
  .alerta-pos { color: #993C1D; font-weight: 700; }
  .alerta-neg { color: #2D5A27; font-weight: 700; }
  .badge {
    display: inline-block;
    font-size: 8px;
    padding: 2px 6px;
    border-radius: 3px;
    font-weight: 700;
    text-transform: uppercase;
  }
  .badge-critico { background: #FDF0EF; color: #C0392B; }
  .badge-bajo    { background: #FFF8E1; color: #B8860B; }

  .barra-cat { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
  .barra-cat .nombre { width: 150px; font-size: 10px; }
  .barra-cat .track { flex: 1; height: 8px; background: #EAE4DA; border-radius: 4px; overflow: hidden; }
  .barra-cat .fill { height: 100%; background: #2D5A27; }
  .barra-cat .pct { width: 50px; text-align: right; font-size: 10px; font-family: 'Courier New', monospace; color: #8A7A6A; }

  .footer {
    margin-top: 28px;
    padding-top: 10px;
    border-top: 1px solid #D4CCBF;
    font-size: 9px;
    color: #8A7A6A;
    text-align: center;
  }

  .sin-datos { font-size: 11px; color: #8A7A6A; font-style: italic; padding: 8px 0; }
</style>
</head>
<body>

  <div class="header">
    <div>
      <h1>SIGAV</h1>
      <div class="sub">Reporte ejecutivo de gestión</div>
    </div>
    <div class="meta">
      <strong>${d.organizacion}</strong><br>
      Generado: ${d.fechaGeneracion}<br>
      Cotización USD: $${d.cotizacionDolar.toLocaleString('es-AR')}
    </div>
  </div>

  <div class="kpis">
    <div class="kpi">
      <div class="label">Hectáreas en campaña</div>
      <div class="valor">${d.totalHectareas.toLocaleString('es-AR')}</div>
    </div>
    <div class="kpi">
      <div class="label">Inversión total</div>
      <div class="valor">USD ${Math.round(d.totalCostoUsd).toLocaleString('es-AR')}</div>
    </div>
    <div class="kpi">
      <div class="label">Costo promedio / ha</div>
      <div class="valor">USD ${d.costoPromedioHa}</div>
    </div>
    <div class="kpi">
      <div class="label">Lotes sobre presupuesto</div>
      <div class="valor">${d.lotes.filter(l => l.alerta).length}</div>
    </div>
  </div>

  <div class="seccion">
    <div class="seccion-titulo">Estructura de costos por categoría</div>
    ${d.estructuraCostos.length === 0
      ? '<div class="sin-datos">Sin costos registrados en el período.</div>'
      : d.estructuraCostos.map(c => `
        <div class="barra-cat">
          <div class="nombre">${ETIQUETAS_CATEGORIA[c.categoria] ?? c.categoria}</div>
          <div class="track"><div class="fill" style="width:${c.porcentaje}%"></div></div>
          <div class="pct">${c.porcentaje}%</div>
        </div>
      `).join('')
    }
  </div>

  <div class="seccion">
    <div class="seccion-titulo">Costo por lote y desvío presupuestario</div>
    ${d.lotes.length === 0 ? '<div class="sin-datos">Sin campañas activas.</div>' : `
    <table>
      <thead>
        <tr>
          <th>Lote</th>
          <th>Campaña</th>
          <th>Has</th>
          <th>Costo/ha</th>
          <th>Presup./ha</th>
          <th>Desvío</th>
        </tr>
      </thead>
      <tbody>
        ${d.lotes.map(l => `
          <tr>
            <td>${l.lote}</td>
            <td>${l.campana}</td>
            <td class="num">${l.hectareas}</td>
            <td class="num">USD ${l.costoUsdHa}</td>
            <td class="num">${l.presupuestoHa ? `USD ${l.presupuestoHa}` : '—'}</td>
            <td class="num ${l.desvioUsdHa !== null ? (l.desvioUsdHa > 0 ? 'alerta-pos' : 'alerta-neg') : ''}">
              ${l.desvioUsdHa !== null ? `${l.desvioUsdHa > 0 ? '+' : ''}${l.desvioUsdHa}` : '—'}
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
    `}
  </div>

  <div class="seccion">
    <div class="seccion-titulo">Alertas de stock</div>
    ${d.alertasStock.length === 0 ? '<div class="sin-datos">Stock en niveles normales.</div>' : `
    <table>
      <thead><tr><th>Insumo</th><th>Cantidad</th><th>Estado</th></tr></thead>
      <tbody>
        ${d.alertasStock.map(a => `
          <tr>
            <td>${a.insumo}</td>
            <td class="num">${a.cantidad} ${a.unidad.toLowerCase()}</td>
            <td><span class="badge badge-${a.severidad === 'critico' ? 'critico' : 'bajo'}">${a.severidad}</span></td>
          </tr>
        `).join('')}
      </tbody>
    </table>
    `}
  </div>

  <div class="footer">
    SIGAV — Sistema Integrado de Gestión Agropecuaria por Voz · Reporte generado automáticamente
  </div>

</body>
</html>
  `.trim()
}
