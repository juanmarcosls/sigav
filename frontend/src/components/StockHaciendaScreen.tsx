// frontend/src/components/StockHaciendaScreen.tsx
//
// Stock de Hacienda (Rodeo): saldo por categoria, con historial de
// movimientos (Nacimiento / Compra / Venta / Consumo / Muerte).
// No depende de un deposito -- es el rodeo de todo el establecimiento.

import { useEffect, useState } from 'react'
import { api, StockHaciendaItem } from '../lib/api'

const CATEGORIAS = [
  { valor: 'TORO',       label: 'Toros' },
  { valor: 'VACA',       label: 'Vacas' },
  { valor: 'VAQUILLONA', label: 'Vaquillonas' },
  { valor: 'NOVILLO',    label: 'Novillos' },
  { valor: 'NOVILLITO',  label: 'Novillitos' },
  { valor: 'TERNERO',    label: 'Terneros' },
  { valor: 'TERNERA',    label: 'Terneras' },
  { valor: 'OTRO',       label: 'Otra categoría' },
]

const TIPOS_MOVIMIENTO = [
  { valor: 'NACIMIENTO', label: '🐣 Nacimiento' },
  { valor: 'COMPRA',     label: '🛒 Compra' },
  { valor: 'VENTA',      label: '💰 Venta' },
  { valor: 'CONSUMO',    label: '🍖 Consumo interno' },
  { valor: 'MUERTE',     label: '⚠️ Muerte / pérdida' },
]

function etiquetaCategoria(cat: string) {
  return CATEGORIAS.find(c => c.valor === cat)?.label ?? cat
}

export default function StockHaciendaScreen() {
  const [stock, setStock]        = useState<StockHaciendaItem[]>([])
  const [cargando, setCargando]  = useState(true)
  const [error, setError]        = useState<string | null>(null)
  const [modalAbierto, setModal] = useState<'movimiento' | StockHaciendaItem | null>(null)

  async function cargar() {
    setCargando(true)
    setError(null)
    try {
      const data = await api.hacienda.stock()
      setStock(data)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar el stock de hacienda')
    } finally {
      setCargando(false)
    }
  }

  useEffect(() => { cargar() }, [])

  const totalCabezas = stock.reduce((s, x) => s + x.cantidad, 0)
  const valorTotalUsd = stock.reduce((s, x) => s + (x.valorTotalUsd ?? 0), 0)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="grid-kpi">
        <div className="card">
          <div className="kpi-valor">{totalCabezas.toLocaleString('es-AR')}</div>
          <div className="kpi-unidad">cabezas totales en el rodeo</div>
        </div>
        <div className="card">
          <div className="kpi-valor">USD {Math.round(valorTotalUsd).toLocaleString('es-AR')}</div>
          <div className="kpi-unidad">valor total valorizado</div>
        </div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div className="card-titulo" style={{ marginBottom: 0 }}>Composición del Rodeo</div>
          <button className="btn-primario" onClick={() => setModal('movimiento')}>
            + Registrar movimiento
          </button>
        </div>

        {error && <div className="login-error" style={{ marginBottom: 12 }}>{error}</div>}

        <table className="tabla tabla-responsive">
          <thead>
            <tr>
              <th>Categoría</th>
              <th>Cabezas</th>
              <th>Peso prom. (kg)</th>
              <th>Precio refer. (USD/kg)</th>
              <th>Valor total</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {cargando ? (
              <tr><td colSpan={6} className="vacio">Cargando...</td></tr>
            ) : stock.length === 0 ? (
              <tr><td colSpan={6} className="vacio">Todavía no hay hacienda registrada</td></tr>
            ) : (
              stock.map((s, i) => (
                <tr key={i}>
                  <td data-label="Categoría" style={{ fontWeight: 500 }}>{etiquetaCategoria(s.categoria)}</td>
                  <td data-label="Cabezas"><span className="num">{s.cantidad}</span></td>
                  <td data-label="Peso prom.">
                    <span className="num" style={{ color: 'var(--polvo)' }}>
                      {s.pesoPromedioKg != null ? `${s.pesoPromedioKg} kg` : '—'}
                    </span>
                  </td>
                  <td data-label="Precio refer.">
                    <span className="num" style={{ color: 'var(--polvo)' }}>
                      {s.precioReferUsdKg != null ? `USD ${s.precioReferUsdKg}` : '—'}
                    </span>
                  </td>
                  <td data-label="Valor total">
                    <span className="num">{s.valorTotalUsd != null ? `USD ${Math.round(s.valorTotalUsd).toLocaleString('es-AR')}` : '—'}</span>
                  </td>
                  <td data-label="">
                    <button className="btn-link" onClick={() => setModal(s)}>Peso/Precio</button>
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
        <ModalReferencia
          item={modalAbierto}
          onCerrar={() => setModal(null)}
          onGuardado={() => { setModal(null); cargar() }}
        />
      )}
    </div>
  )
}

function ModalMovimiento({ onCerrar, onGuardado }: { onCerrar: () => void; onGuardado: () => void }) {
  const [categoria, setCategoria]       = useState('TERNERO')
  const [tipo, setTipo]                 = useState<'NACIMIENTO' | 'COMPRA' | 'VENTA' | 'CONSUMO' | 'MUERTE'>('NACIMIENTO')
  const [cantidad, setCantidad]         = useState('')
  const [pesoPromedio, setPesoPromedio] = useState('')
  const [documento, setDocumento]       = useState('')
  const [observaciones, setObservaciones] = useState('')
  const [guardando, setGuardando]       = useState(false)
  const [error, setError]               = useState<string | null>(null)

  async function guardar() {
    const cantidadNum = parseInt(cantidad, 10)
    if (!cantidadNum || cantidadNum <= 0) { setError('Ingresá una cantidad de cabezas válida'); return }

    setGuardando(true)
    setError(null)
    try {
      const res = await api.hacienda.registrarMovimiento({
        categoria, tipo,
        cantidad: cantidadNum,
        pesoPromedioKg: pesoPromedio.trim() ? parseFloat(pesoPromedio.replace(',', '.')) : undefined,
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
        <div className="grabar-titulo" style={{ marginBottom: 16 }}>Registrar movimiento de hacienda</div>

        {error && <div className="login-error" style={{ marginBottom: 12 }}>{error}</div>}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--polvo)' }}>Categoría</label>
            <select
              value={categoria}
              onChange={e => setCategoria(e.target.value)}
              style={{ width: '100%', padding: 10, borderRadius: 8, marginTop: 4 }}
            >
              {CATEGORIAS.map(c => <option key={c.valor} value={c.valor}>{c.label}</option>)}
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

          <div>
            <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--polvo)' }}>Cantidad de cabezas</label>
            <input
              type="number"
              inputMode="numeric"
              value={cantidad}
              onChange={e => setCantidad(e.target.value)}
              placeholder="Ej: 5"
              style={{ width: '100%', padding: 10, borderRadius: 8, marginTop: 4 }}
            />
          </div>

          {(tipo === 'VENTA' || tipo === 'COMPRA') && (
            <div>
              <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--polvo)' }}>Peso promedio (kg/cab., opcional)</label>
              <input
                type="number"
                inputMode="decimal"
                value={pesoPromedio}
                onChange={e => setPesoPromedio(e.target.value)}
                placeholder="Ej: 380"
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
              placeholder='Ej: "Guía A-4699" o "Contrato SJ-101"'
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

function ModalReferencia({
  item, onCerrar, onGuardado,
}: {
  item: StockHaciendaItem
  onCerrar: () => void
  onGuardado: () => void
}) {
  const [peso, setPeso]           = useState(item.pesoPromedioKg != null ? String(item.pesoPromedioKg) : '')
  const [precio, setPrecio]       = useState(item.precioReferUsdKg != null ? String(item.precioReferUsdKg) : '')
  const [guardando, setGuardando] = useState(false)
  const [error, setError]         = useState<string | null>(null)

  async function guardar() {
    setGuardando(true)
    setError(null)
    try {
      await api.hacienda.editarReferencia(item.categoria, {
        pesoPromedioKg:   peso.trim() ? parseFloat(peso.replace(',', '.')) : null,
        precioReferUsdKg: precio.trim() ? parseFloat(precio.replace(',', '.')) : null,
      })
      onGuardado()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={() => { if (!guardando) onCerrar() }}>
      <div className="modal-card" onClick={e => e.stopPropagation()} style={{ maxWidth: 380 }}>
        <div className="grabar-titulo" style={{ marginBottom: 16 }}>
          {etiquetaCategoria(item.categoria)} — peso y precio de referencia
        </div>

        {error && <div className="login-error" style={{ marginBottom: 12 }}>{error}</div>}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--polvo)' }}>Peso promedio (kg/cab.)</label>
            <input
              type="number"
              inputMode="decimal"
              value={peso}
              onChange={e => setPeso(e.target.value)}
              placeholder="Ej: 420"
              style={{ width: '100%', padding: 10, borderRadius: 8, marginTop: 4 }}
            />
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--polvo)' }}>Precio de referencia (USD/kg)</label>
            <input
              type="number"
              inputMode="decimal"
              value={precio}
              onChange={e => setPrecio(e.target.value)}
              placeholder="Ej: 2.10"
              style={{ width: '100%', padding: 10, borderRadius: 8, marginTop: 4 }}
            />
          </div>
        </div>
        <div style={{ fontSize: 11, color: '#999', marginTop: 8 }}>
          Estos valores solo se usan para valorizar el rodeo en el tablero — no afectan ninguna venta ya registrada.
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
