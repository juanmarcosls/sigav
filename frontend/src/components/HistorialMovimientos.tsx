// frontend/src/components/HistorialMovimientos.tsx
import { useState, useEffect, useCallback, useRef } from 'react'
import { api, FiltrosMovimientos, FiltrosDisponibles, MovimientoDetalle } from '../lib/api'

const ETIQUETAS_TIPO: Record<string, { label: string; color: string }> = {
  INGRESO:    { label: 'Ingreso',    color: 'var(--pasto)'  },
  EGRESO:     { label: 'Egreso',     color: 'var(--alerta)' },
  AJUSTE:     { label: 'Ajuste',     color: 'var(--trigo)'  },
  DEVOLUCION: { label: 'Devolución', color: 'var(--polvo)'  },
}

export default function HistorialMovimientos() {
  const [filtros, setFiltros]       = useState<FiltrosMovimientos>({ page: 1, limit: 20 })
  const [busquedaInput, setBusqueda] = useState('')
  const [opciones, setOpciones]     = useState<FiltrosDisponibles>({ insumos: [], lotes: [] })
  const [resultado, setResultado]   = useState<{ data: MovimientoDetalle[]; total: number; pages: number } | null>(null)
  const [cargando, setCargando]     = useState(true)
  const debounceRef = useRef<ReturnType<typeof setTimeout>>()

  // Cargar opciones de filtro una sola vez
  useEffect(() => {
    api.stock.filtrosDisponibles().then(setOpciones).catch(() => {})
  }, [])

  // Debounce de la búsqueda de texto — espera 400ms después de tipear
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      setFiltros(f => ({ ...f, busqueda: busquedaInput, page: 1 }))
    }, 400)
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current) }
  }, [busquedaInput])

  const cargar = useCallback(() => {
    setCargando(true)
    api.stock.movimientos(filtros)
      .then(r => setResultado(r))
      .catch(() => setResultado(null))
      .finally(() => setCargando(false))
  }, [filtros])

  useEffect(() => { cargar() }, [cargar])

  function actualizarFiltro<K extends keyof FiltrosMovimientos>(key: K, value: FiltrosMovimientos[K]) {
    setFiltros(f => ({ ...f, [key]: value, page: 1 }))
  }

  function cambiarPagina(nuevaPagina: number) {
    setFiltros(f => ({ ...f, page: nuevaPagina }))
  }

  function limpiarFiltros() {
    setBusqueda('')
    setFiltros({ page: 1, limit: 20 })
  }

  const hayFiltrosActivos = !!(filtros.tipo || filtros.insumoId || filtros.loteId || filtros.desde || filtros.hasta || filtros.busqueda)

  return (
    <div className="card">
      <div className="card-titulo">Historial de movimientos</div>

      {/* ── Barra de filtros ──────────────────────────────────── */}
      <div className="filtros-bar">
        <input
          type="text"
          placeholder="Buscar por insumo, lote, usuario u observación..."
          value={busquedaInput}
          onChange={(e) => setBusqueda(e.target.value)}
          className="filtro-input filtro-busqueda"
        />

        <select
          value={filtros.tipo ?? ''}
          onChange={(e) => actualizarFiltro('tipo', e.target.value as any)}
          className="filtro-select"
        >
          <option value="">Todos los tipos</option>
          <option value="INGRESO">Ingreso</option>
          <option value="EGRESO">Egreso</option>
          <option value="AJUSTE">Ajuste</option>
          <option value="DEVOLUCION">Devolución</option>
        </select>

        <select
          value={filtros.loteId ?? ''}
          onChange={(e) => actualizarFiltro('loteId', e.target.value)}
          className="filtro-select"
        >
          <option value="">Todos los lotes</option>
          {opciones.lotes.map(l => <option key={l.id} value={l.id}>{l.nombre}</option>)}
        </select>

        <select
          value={filtros.insumoId ?? ''}
          onChange={(e) => actualizarFiltro('insumoId', e.target.value)}
          className="filtro-select"
        >
          <option value="">Todos los insumos</option>
          {opciones.insumos.map(i => <option key={i.id} value={i.id}>{i.nombre}</option>)}
        </select>

        <input
          type="date"
          value={filtros.desde ?? ''}
          onChange={(e) => actualizarFiltro('desde', e.target.value)}
          className="filtro-input"
          title="Desde"
        />
        <input
          type="date"
          value={filtros.hasta ?? ''}
          onChange={(e) => actualizarFiltro('hasta', e.target.value)}
          className="filtro-input"
          title="Hasta"
        />

        {hayFiltrosActivos && (
          <button onClick={limpiarFiltros} className="filtro-limpiar">
            ✕ Limpiar filtros
          </button>
        )}
      </div>

      {/* ── Resultados ─────────────────────────────────────────── */}
      {cargando && <div className="loading">Buscando movimientos...</div>}

      {!cargando && resultado && resultado.data.length === 0 && (
        <div className="vacio">
          {hayFiltrosActivos
            ? 'No se encontraron movimientos con esos filtros.'
            : 'Todavía no hay movimientos registrados.'}
        </div>
      )}

      {!cargando && resultado && resultado.data.length > 0 && (
        <>
          <div style={{ fontSize: 12, color: 'var(--polvo)', marginBottom: 10, fontFamily: 'var(--font-data)' }}>
            {resultado.total} resultado{resultado.total !== 1 ? 's' : ''}
          </div>

          <table className="tabla">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Tipo</th>
                <th>Insumo</th>
                <th>Cantidad</th>
                <th>Lote</th>
                <th>Usuario</th>
                <th>Observaciones</th>
              </tr>
            </thead>
            <tbody>
              {resultado.data.map(m => {
                const tipoInfo = ETIQUETAS_TIPO[m.tipo] ?? { label: m.tipo, color: 'var(--surco)' }
                return (
                  <tr key={m.id}>
                    <td style={{ fontSize: 13, color: 'var(--polvo)' }}>
                      {new Date(m.fechaRegistro).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit' })}
                    </td>
                    <td>
                      <span style={{ color: tipoInfo.color, fontWeight: 500, fontSize: 13 }}>
                        {tipoInfo.label}
                      </span>
                    </td>
                    <td>{m.insumo.nombre}</td>
                    <td>
                      <span className="num">
                        {m.tipo === 'EGRESO' ? '−' : m.tipo === 'INGRESO' ? '+' : ''}
                        {m.cantidad.toLocaleString('es-AR')} {m.insumo.unidad.toLowerCase()}
                      </span>
                    </td>
                    <td style={{ fontSize: 13 }}>{m.lote?.nombre ?? '—'}</td>
                    <td style={{ fontSize: 13, color: 'var(--polvo)' }}>{m.usuario.nombre}</td>
                    <td style={{ fontSize: 12, color: 'var(--polvo)', maxWidth: 220 }}>
                      {m.observaciones ?? '—'}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>

          {/* ── Paginación ──────────────────────────────────────── */}
          {resultado.pages > 1 && (
            <div className="paginacion">
              <button
                disabled={(filtros.page ?? 1) <= 1}
                onClick={() => cambiarPagina((filtros.page ?? 1) - 1)}
              >
                ← Anterior
              </button>
              <span>Página {filtros.page ?? 1} de {resultado.pages}</span>
              <button
                disabled={(filtros.page ?? 1) >= resultado.pages}
                onClick={() => cambiarPagina((filtros.page ?? 1) + 1)}
              >
                Siguiente →
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
