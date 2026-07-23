// frontend/src/components/StockGranosScreen.tsx
//
// Stock de Granos: saldo por cultivo + silo/deposito, con el
// historial de movimientos (Ingreso Cosecha / Salida Venta /
// Salida Consumo). Mismo espiritu que la pantalla de Stock de
// insumos, pero en toneladas y por cultivo.

import { useEffect, useState } from 'react'
import { api, StockGranoItem } from '../lib/api'
import ComboboxDinamico from './ComboboxDinamico'

const CULTIVOS_GRANO = [
  { valor: 'SOJA',    label: 'Soja' },
  { valor: 'MAIZ',    label: 'Maíz' },
  { valor: 'TRIGO',   label: 'Trigo' },
  { valor: 'GIRASOL', label: 'Girasol' },
  { valor: 'SORGO',   label: 'Sorgo' },
  { valor: 'AVENA',   label: 'Avena' },
  { valor: 'ALFALFA', label: 'Alfalfa' },
]

const TIPOS_MOVIMIENTO = [
  { valor: 'INGRESO_COSECHA', label: '🌾 Ingreso por cosecha' },
  { valor: 'SALIDA_VENTA',    label: '💰 Salida por venta' },
  { valor: 'SALIDA_CONSUMO',  label: '🐄 Salida por consumo interno' },
]

export default function StockGranosScreen() {
  const [stock, setStock]         = useState<StockGranoItem[]>([])
  const [cargando, setCargando]   = useState(true)
  const [error, setError]         = useState<string | null>(null)
  const [modalAbierto, setModal]  = useState<'movimiento' | StockGranoItem | null>(null)

  async function cargar() {
    setCargando(true)
    setError(null)
    try {
      const data = await api.granos.stock()
      setStock(data)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar el stock de granos')
    } finally {
      setCargando(false)
    }
  }

  useEffect(() => { cargar() }, [])

  const valorTotalUsd = stock.reduce((s, x) => s + (x.valorTotalUsd ?? 0), 0)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="grid-kpi">
        <div className="card">
          <div className="kpi-valor">{stock.reduce((s, x) => s + x.toneladas, 0).toLocaleString('es-AR')}</div>
          <div className="kpi-unidad">toneladas totales en stock</div>
        </div>
        <div className="card">
          <div className="kpi-valor">USD {Math.round(valorTotalUsd).toLocaleString('es-AR')}</div>
          <div className="kpi-unidad">valor total valorizado</div>
        </div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div className="card-titulo" style={{ marginBottom: 0 }}>Stock de Granos</div>
          <button className="btn-primario" onClick={() => setModal('movimiento')}>
            + Registrar movimiento
          </button>
        </div>

        {error && <div className="login-error" style={{ marginBottom: 12 }}>{error}</div>}

        <table className="tabla tabla-responsive">
          <thead>
            <tr>
              <th>Cultivo</th>
              <th>Depósito / Silo</th>
              <th>Stock (tn)</th>
              <th>Precio refer. (USD/tn)</th>
              <th>Valor total</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {cargando ? (
              <tr><td colSpan={6} className="vacio">Cargando...</td></tr>
            ) : stock.length === 0 ? (
              <tr><td colSpan={6} className="vacio">Todavía no hay stock de granos registrado</td></tr>
            ) : (
              stock.map((s, i) => (
                <tr key={i}>
                  <td data-label="Cultivo" style={{ fontWeight: 500 }}>
                    {CULTIVOS_GRANO.find(c => c.valor === s.cultivo)?.label ?? s.cultivo}
                  </td>
                  <td data-label="Depósito / Silo">{s.deposito}</td>
                  <td data-label="Stock (tn)"><span className="num">{s.toneladas.toLocaleString('es-AR')}</span></td>
                  <td data-label="Precio refer.">
                    <span className="num" style={{ color: 'var(--polvo)' }}>
                      {s.precioReferUsd != null ? `USD ${s.precioReferUsd}` : '—'}
                    </span>
                  </td>
                  <td data-label="Valor total">
                    <span className="num">{s.valorTotalUsd != null ? `USD ${Math.round(s.valorTotalUsd).toLocaleString('es-AR')}` : '—'}</span>
                  </td>
                  <td data-label="">
                    <button className="btn-link" onClick={() => setModal(s)}>Precio</button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {modalAbierto === 'movimiento' && (
        <ModalMovimiento onCerrar={() => setModal(null)} onGuardado={() => { setModal(null); cargar() }} />
      )}

      {modalAbierto && modalAbierto !== 'movimiento' && (
        <ModalPrecioReferencia
          item={modalAbierto}
          onCerrar={() => setModal(null)}
          onGuardado={() => { setModal(null); cargar() }}
        />
      )}
    </div>
  )
}

function ModalMovimiento({ onCerrar, onGuardado }: { onCerrar: () => void; onGuardado: () => void }) {
  const [cultivo, setCultivo]           = useState('SOJA')
  const [depositoId, setDepositoId]     = useState('')
  const [tipo, setTipo]                 = useState<'INGRESO_COSECHA' | 'SALIDA_VENTA' | 'SALIDA_CONSUMO'>('INGRESO_COSECHA')
  const [toneladas, setToneladas]       = useState('')
  const [humedad, setHumedad]           = useState('')
  const [documento, setDocumento]       = useState('')
  const [observaciones, setObservaciones] = useState('')
  const [guardando, setGuardando]       = useState(false)
  const [error, setError]               = useState<string | null>(null)

  async function guardar() {
    if (!depositoId) { setError('Elegí un depósito o silo'); return }
    const toneladasNum = parseFloat(toneladas.replace(',', '.'))
    if (!toneladasNum || toneladasNum <= 0) { setError('Ingresá una cantidad válida de toneladas'); return }

    setGuardando(true)
    setError(null)
    try {
      const res = await api.granos.registrarMovimiento({
        cultivo, depositoId, tipo,
        toneladas: toneladasNum,
        humedad: humedad.trim() ? parseFloat(humedad.replace(',', '.')) : undefined,
        documento: documento.trim() || undefined,
        observaciones: observaciones.trim() || undefined,
      })
      alert(res.mensaje)
      onGuardado()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo registrar el movimiento')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={() => { if (!guardando) onCerrar() }}>
      <div className="modal-card" onClick={e => e.stopPropagation()} style={{ maxWidth: 440 }}>
        <div className="grabar-titulo" style={{ marginBottom: 16 }}>Registrar movimiento de granos</div>

        {error && <div className="login-error" style={{ marginBottom: 12 }}>{error}</div>}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--polvo)' }}>Cultivo</label>
            <select
              value={cultivo}
              onChange={e => setCultivo(e.target.value)}
              style={{ width: '100%', padding: 10, borderRadius: 8, marginTop: 4 }}
            >
              {CULTIVOS_GRANO.map(c => <option key={c.valor} value={c.valor}>{c.label}</option>)}
            </select>
          </div>

          <div>
            <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--polvo)' }}>Tipo de movimiento</label>
            <select
              value={tipo}
              onChange={e => setTipo(e.target.value as any)}
              style={{ width: '100%', padding: 10, borderRadius: 8, marginTop: 4 }}
            >
              {TIPOS_MOVIMIENTO.map(t => <option key={t.valor} value={t.valor}>{t.label}</option>)}
            </select>
          </div>

          <ComboboxDinamico
            tipo="deposito"
            label="Depósito / Silo"
            valorInicialTexto=""
            onSeleccionar={(id) => setDepositoId(id ?? '')}
          />

          <div>
            <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--polvo)' }}>Toneladas</label>
            <input
              type="number"
              inputMode="decimal"
              value={toneladas}
              onChange={e => setToneladas(e.target.value)}
              placeholder="Ej: 250"
              style={{ width: '100%', padding: 10, borderRadius: 8, marginTop: 4 }}
            />
          </div>

          {tipo === 'INGRESO_COSECHA' && (
            <div>
              <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--polvo)' }}>Humedad % (opcional)</label>
              <input
                type="number"
                inputMode="decimal"
                value={humedad}
                onChange={e => setHumedad(e.target.value)}
                placeholder="Ej: 13.5"
                style={{ width: '100%', padding: 10, borderRadius: 8, marginTop: 4 }}
              />
            </div>
          )}

          <div>
            <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--polvo)' }}>Documento (opcional)</label>
            <input
              type="text"
              value={documento}
              onChange={e => setDocumento(e.target.value)}
              placeholder='Ej: "Parte Cosecha 12" o "Contrato SJ-101"'
              style={{ width: '100%', padding: 10, borderRadius: 8, marginTop: 4 }}
            />
          </div>

          <div>
            <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--polvo)' }}>Observaciones (opcional)</label>
            <input
              type="text"
              value={observaciones}
              onChange={e => setObservaciones(e.target.value)}
              style={{ width: '100%', padding: 10, borderRadius: 8, marginTop: 4 }}
            />
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
          <button className="btn-primario" style={{ flex: 1 }} onClick={guardar} disabled={guardando}>
            {guardando ? 'Guardando...' : '✅ Guardar'}
          </button>
          <button className="btn-secundario" style={{ flex: 1 }} onClick={onCerrar} disabled={guardando}>
            Cancelar
          </button>
        </div>
      </div>
    </div>
  )
}

function ModalPrecioReferencia({
  item, onCerrar, onGuardado,
}: {
  item: StockGranoItem
  onCerrar: () => void
  onGuardado: () => void
}) {
  const [precio, setPrecio]       = useState(item.precioReferUsd != null ? String(item.precioReferUsd) : '')
  const [guardando, setGuardando] = useState(false)
  const [error, setError]         = useState<string | null>(null)

  async function guardar() {
    setGuardando(true)
    setError(null)
    try {
      await api.granos.editarPrecioReferencia(item.cultivo, item.depositoId, {
        precioReferUsd: precio.trim() ? parseFloat(precio.replace(',', '.')) : null,
      })
      onGuardado()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar el precio')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={() => { if (!guardando) onCerrar() }}>
      <div className="modal-card" onClick={e => e.stopPropagation()} style={{ maxWidth: 380 }}>
        <div className="grabar-titulo" style={{ marginBottom: 16 }}>
          Precio de referencia — {item.deposito}
        </div>

        {error && <div className="login-error" style={{ marginBottom: 12 }}>{error}</div>}

        <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--polvo)' }}>Precio por tonelada (USD)</label>
        <input
          type="number"
          inputMode="decimal"
          value={precio}
          onChange={e => setPrecio(e.target.value)}
          placeholder="Ej: 320"
          style={{ width: '100%', padding: 10, borderRadius: 8, marginTop: 4 }}
        />
        <div style={{ fontSize: 11, color: '#999', marginTop: 4 }}>
          Se usa solo para valorizar el stock en el tablero, no afecta ninguna venta ya cerrada.
        </div>

        <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
          <button className="btn-primario" style={{ flex: 1 }} onClick={guardar} disabled={guardando}>
            {guardando ? 'Guardando...' : '✅ Guardar'}
          </button>
          <button className="btn-secundario" style={{ flex: 1 }} onClick={onCerrar} disabled={guardando}>
            Cancelar
          </button>
        </div>
      </div>
    </div>
  )
}
