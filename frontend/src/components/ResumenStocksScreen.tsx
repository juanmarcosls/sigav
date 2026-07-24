// frontend/src/components/ResumenStocksScreen.tsx
//
// Tablero consolidado de los 4 stocks: Insumos, Granos, Hacienda,
// Combustible -- el equivalente a la hoja "Resumen General de
// Stocks" del Excel, pero calculado en vivo a partir de los datos
// que ya carga cada modulo.

import { useEffect, useState } from 'react'
import { api, ResumenStocks } from '../lib/api'

export default function ResumenStocksScreen() {
  const [resumen, setResumen]   = useState<ResumenStocks | null>(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError]       = useState<string | null>(null)

  useEffect(() => {
    api.resumenStocks.get()
      .then(setResumen)
      .catch(e => setError(e instanceof Error ? e.message : 'No se pudo cargar el resumen'))
      .finally(() => setCargando(false))
  }, [])

  if (cargando) return <div className="loading">Cargando resumen...</div>
  if (error)    return <div className="loading" style={{ color: 'var(--alerta)' }}>Error: {error}</div>
  if (!resumen) return null

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="grid-kpi">
        <div className="card">
          <div className="kpi-valor">USD {Math.round(resumen.valorTotalGeneralUsd).toLocaleString('es-AR')}</div>
          <div className="kpi-unidad">valor total de todos los stocks</div>
        </div>
        <div className="card">
          <div className="kpi-icono" style={{
            background: resumen.totalAlertas > 0 ? 'var(--alerta-bg)' : '#E8F5E9',
            color: resumen.totalAlertas > 0 ? 'var(--alerta)' : 'var(--pasto)',
          }}>
            ⚠️
          </div>
          <div className="kpi-valor" style={{ color: resumen.totalAlertas > 0 ? 'var(--alerta)' : undefined }}>
            {resumen.totalAlertas}
          </div>
          <div className="kpi-unidad">alertas activas entre todos los stocks</div>
        </div>
      </div>

      <div className="grid-3">
        <div className="card">
          <div className="card-titulo">📦 Insumos</div>
          <div className="kpi-valor" style={{ fontSize: 28 }}>{resumen.insumos.itemsConStock}</div>
          <div className="kpi-unidad">insumos con stock</div>
          <div style={{ marginTop: 12, fontSize: 14 }}>
            <span className="num">USD {Math.round(resumen.insumos.valorTotalUsd).toLocaleString('es-AR')}</span>
            <span style={{ color: 'var(--polvo)' }}> valorizado</span>
          </div>
          {resumen.insumos.alertas.length > 0 && (
            <div style={{ marginTop: 10 }}>
              {resumen.insumos.alertas.slice(0, 3).map((a, i) => (
                <div key={i} className="alerta-item" style={{ fontSize: 12 }}>
                  <span>{a.nombre}</span>
                  <span className="badge badge-critico">{a.cantidad} {a.unidad.toLowerCase()}</span>
                </div>
              ))}
              {resumen.insumos.alertas.length > 3 && (
                <div style={{ fontSize: 11, color: 'var(--polvo)', marginTop: 4 }}>
                  +{resumen.insumos.alertas.length - 3} más con stock bajo
                </div>
              )}
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-titulo">🌾 Granos</div>
          <div className="kpi-valor" style={{ fontSize: 28 }}>{resumen.granos.toneladasTotales.toLocaleString('es-AR')}</div>
          <div className="kpi-unidad">toneladas totales</div>
          <div style={{ marginTop: 12, fontSize: 14 }}>
            <span className="num">USD {Math.round(resumen.granos.valorTotalUsd).toLocaleString('es-AR')}</span>
            <span style={{ color: 'var(--polvo)' }}> valorizado</span>
          </div>
        </div>

        <div className="card">
          <div className="card-titulo">🐄 Hacienda</div>
          <div className="kpi-valor" style={{ fontSize: 28 }}>{resumen.hacienda.cabezasTotales.toLocaleString('es-AR')}</div>
          <div className="kpi-unidad">cabezas en el rodeo</div>
          <div style={{ marginTop: 12, fontSize: 14 }}>
            <span className="num">USD {Math.round(resumen.hacienda.valorTotalUsd).toLocaleString('es-AR')}</span>
            <span style={{ color: 'var(--polvo)' }}> valorizado</span>
          </div>
        </div>
      </div>

      <div className="card" style={{ maxWidth: 400 }}>
        <div className="card-titulo">⛽ Combustible</div>
        <div className="kpi-valor" style={{ fontSize: 28 }}>{resumen.combustible.litrosTotales.toLocaleString('es-AR')} L</div>
        <div className="kpi-unidad">litros totales en tanques</div>
        <div style={{ marginTop: 12, fontSize: 14, display: 'flex', justifyContent: 'space-between' }}>
          <span>
            <span className="num">USD {Math.round(resumen.combustible.valorTotalUsd).toLocaleString('es-AR')}</span>
            <span style={{ color: 'var(--polvo)' }}> valorizado</span>
          </span>
          {resumen.combustible.tanquesBajos > 0 && (
            <span className="badge badge-critico">{resumen.combustible.tanquesBajos} tanque(s) bajo</span>
          )}
        </div>
      </div>
    </div>
  )
}
