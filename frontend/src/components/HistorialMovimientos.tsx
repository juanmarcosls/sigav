// frontend/src/components/HistorialMovimientos.tsx
import { useState, useEffect, useCallback, useRef, FormEvent } from 'react'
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
  const [opciones, setOpciones]     = useState<FiltrosDisponibles>({ insumos: [], lotes: [], depositos: [] })
  const [resultado, setResultado]   = useState<{ data: MovimientoDetalle[]; total: number; pages: number } | null>(null)
  const [cargando, setCargando]     = useState(true)
  const [editando, setEditando]     = useState<MovimientoDetalle | null>(null)
  const [creandoNuevo, setCreandoNuevo] = useState(false)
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

  async function handleEliminar(m: MovimientoDetalle) {
    const tipoTexto = m.tipo === 'EGRESO' ? 'egreso' : m.tipo === 'INGRESO' ? 'ingreso' : 'movimiento'
    if (!confirm(
      `¿Eliminar este ${tipoTexto} de ${m.cantidad} ${m.insumo.unidad.toLowerCase()} de ${m.insumo.nombre}?\n\n` +
      `El stock y los costos asociados se van a ajustar automáticamente.`
    )) return

    try {
      await api.stock.eliminarMovimiento(m.id)
      cargar()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'No se pudo eliminar el movimiento')
    }
  }

  function limpiarFiltros() {
    setBusqueda('')
    setFiltros({ page: 1, limit: 20 })
  }

  const hayFiltrosActivos = !!(filtros.tipo || filtros.insumoId || filtros.loteId || filtros.desde || filtros.hasta || filtros.busqueda)

  return (
    <div className="card">
      <div className="card-header-flex" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <div className="card-titulo" style={{ margin: 0 }}>Historial de movimientos</div>
        <button className="btn-primario" onClick={() => setCreandoNuevo(true)}>
          + Nuevo movimiento
        </button>
      </div>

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

          <table className="tabla tabla-responsive">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Tipo</th>
                <th>Insumo</th>
                <th>Cantidad</th>
                <th>Lote</th>
                <th>Usuario</th>
                <th>Observaciones</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {resultado.data.map(m => {
                const tipoInfo = ETIQUETAS_TIPO[m.tipo] ?? { label: m.tipo, color: 'var(--surco)' }
                return (
                  <tr key={m.id}>
                    <td data-label="Fecha" style={{ fontSize: 13, color: 'var(--polvo)' }}>
                      {new Date(m.fechaRegistro).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit' })}
                    </td>
                    <td data-label="Tipo">
                      <span style={{ color: tipoInfo.color, fontWeight: 500, fontSize: 13 }}>
                        {tipoInfo.label}
                      </span>
                    </td>
                    <td data-label="Insumo">{m.insumo.nombre}</td>
                    <td data-label="Cantidad">
                      <span className="num">
                        {m.tipo === 'EGRESO' ? '−' : m.tipo === 'INGRESO' ? '+' : ''}
                        {m.cantidad.toLocaleString('es-AR')} {m.insumo.unidad.toLowerCase()}
                      </span>
                    </td>
                    <td data-label="Lote" style={{ fontSize: 13 }}>{m.lote?.nombre ?? '—'}</td>
                    <td data-label="Usuario" style={{ fontSize: 13, color: 'var(--polvo)' }}>{m.usuario.nombre}</td>
                    <td data-label="Observaciones" style={{ fontSize: 12, color: 'var(--polvo)', maxWidth: 220 }}>
                      {m.observaciones ?? '—'}
                    </td>
                    <td data-label="" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <button className="btn-link" onClick={() => setEditando(m)}>Editar</button>
                      <button className="btn-link btn-link-rojo" onClick={() => handleEliminar(m)}>Eliminar</button>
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

      {editando && (
        <ModalEditarMovimiento
          movimiento={editando}
          onClose={() => setEditando(null)}
          onGuardado={() => { setEditando(null); cargar() }}
        />
      )}

      {creandoNuevo && (
        <ModalNuevoMovimiento
          opciones={opciones}
          onClose={() => setCreandoNuevo(false)}
          onGuardado={() => { setCreandoNuevo(false); cargar() }}
        />
      )}
    </div>
  )
}

// ── Modal de edición de un movimiento ──────────────────────────────
function ModalEditarMovimiento({
  movimiento, onClose, onGuardado,
}: {
  movimiento: MovimientoDetalle
  onClose: () => void
  onGuardado: () => void
}) {
  const [cantidad, setCantidad]         = useState(String(movimiento.cantidad))
  const [observaciones, setObservaciones] = useState(movimiento.observaciones ?? '')
  const [guardando, setGuardando]       = useState(false)
  const [error, setError]               = useState<string | null>(null)

  const cantidadNum = parseFloat(cantidad)
  const cambioDeCantidad = !isNaN(cantidadNum) && cantidadNum !== movimiento.cantidad

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)

    if (isNaN(cantidadNum) || cantidadNum <= 0) {
      setError('Ingresá una cantidad válida mayor a cero')
      return
    }

    setGuardando(true)
    try {
      await api.stock.editarMovimiento(movimiento.id, {
        cantidad:      cantidadNum,
        observaciones: observaciones || null,
      })
      onGuardado()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar el cambio')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <h3 className="modal-titulo">Editar movimiento</h3>

        <div style={{ fontSize: 13, color: 'var(--polvo)', marginBottom: 16, lineHeight: 1.5 }}>
          {ETIQUETAS_TIPO[movimiento.tipo]?.label ?? movimiento.tipo} de <strong style={{ color: 'var(--surco)' }}>{movimiento.insumo.nombre}</strong>
          {movimiento.lote && <> en <strong style={{ color: 'var(--surco)' }}>{movimiento.lote.nombre}</strong></>}
          <br />
          {new Date(movimiento.fechaRegistro).toLocaleDateString('es-AR')} · {movimiento.usuario.nombre}
        </div>

        <form onSubmit={handleSubmit} className="login-form">
          <label className="login-label">
            Cantidad ({movimiento.insumo.unidad.toLowerCase()})
            <input
              type="number"
              step="0.01"
              className="login-input"
              value={cantidad}
              onChange={(e) => setCantidad(e.target.value)}
              disabled={guardando}
              autoFocus
            />
          </label>

          {cambioDeCantidad && (
            <div style={{
              fontSize: 12, background: 'var(--cielo)', border: '1px solid var(--borde)',
              borderRadius: 6, padding: '8px 10px', color: 'var(--surco)',
            }}>
              ⚠️ El stock y el costo de este movimiento se van a recalcular automáticamente
              ({movimiento.cantidad} → {cantidadNum} {movimiento.insumo.unidad.toLowerCase()})
            </div>
          )}

          <label className="login-label">
            Observaciones
            <input
              type="text"
              className="login-input"
              value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)}
              disabled={guardando}
              placeholder="Opcional"
            />
          </label>

          {error && <div className="login-error">{error}</div>}

          <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
            <button type="button" className="btn-secundario" onClick={onClose} disabled={guardando}>
              Cancelar
            </button>
            <button type="submit" className="login-btn" style={{ flex: 1 }} disabled={guardando}>
              {guardando ? 'Guardando...' : 'Guardar cambios'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ── Modal de carga manual de un movimiento nuevo ───────────────────
function ModalNuevoMovimiento({
  opciones, onClose, onGuardado,
}: {
  opciones: FiltrosDisponibles
  onClose: () => void
  onGuardado: () => void
}) {
  const [tipo, setTipo]           = useState<'EGRESO' | 'INGRESO'>('EGRESO')
  const [insumoId, setInsumoId]   = useState('')
  const [depositoId, setDepositoId] = useState(opciones.depositos[0]?.id ?? '')
  const [loteId, setLoteId]       = useState('')
  const [cantidad, setCantidad]   = useState('')
  const [observaciones, setObservaciones] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError]         = useState<string | null>(null)

  const insumoSeleccionado = opciones.insumos.find(i => i.id === insumoId)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)

    const cantidadNum = parseFloat(cantidad)
    if (!insumoId)               return setError('Seleccioná un insumo')
    if (!depositoId)             return setError('Seleccioná un depósito')
    if (isNaN(cantidadNum) || cantidadNum <= 0) return setError('Ingresá una cantidad válida')
    if (tipo === 'EGRESO' && !loteId) return setError('Para un egreso, seleccioná el lote donde se aplicó')

    setGuardando(true)
    try {
      if (tipo === 'EGRESO') {
        await api.stock.registrarEgreso({
          insumoId, depositoId, loteId, cantidad: cantidadNum,
          observaciones: observaciones || undefined,
        })
      } else {
        await api.stock.registrarIngreso({ insumoId, depositoId, cantidad: cantidadNum })
      }
      onGuardado()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo registrar el movimiento')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <h3 className="modal-titulo">Nuevo movimiento</h3>

        <form onSubmit={handleSubmit} className="login-form">
          <label className="login-label">
            Tipo de movimiento
            <select className="login-input" value={tipo} onChange={(e) => setTipo(e.target.value as any)} disabled={guardando}>
              <option value="EGRESO">Egreso (aplicación en un lote)</option>
              <option value="INGRESO">Ingreso (compra de insumo)</option>
            </select>
          </label>

          <label className="login-label">
            Insumo
            <select className="login-input" value={insumoId} onChange={(e) => setInsumoId(e.target.value)} disabled={guardando}>
              <option value="">Seleccioná un insumo</option>
              {opciones.insumos.map(i => <option key={i.id} value={i.id}>{i.nombre}</option>)}
            </select>
          </label>

          <label className="login-label">
            Depósito
            <select className="login-input" value={depositoId} onChange={(e) => setDepositoId(e.target.value)} disabled={guardando}>
              <option value="">Seleccioná un depósito</option>
              {opciones.depositos.map(d => <option key={d.id} value={d.id}>{d.nombre}</option>)}
            </select>
          </label>

          {tipo === 'EGRESO' && (
            <label className="login-label">
              Lote
              <select className="login-input" value={loteId} onChange={(e) => setLoteId(e.target.value)} disabled={guardando}>
                <option value="">Seleccioná un lote</option>
                {opciones.lotes.map(l => <option key={l.id} value={l.id}>{l.nombre}</option>)}
              </select>
            </label>
          )}

          <label className="login-label">
            Cantidad {insumoSeleccionado?.unidad ? `(${insumoSeleccionado.unidad.toLowerCase()})` : ''}
            <input
              type="number"
              step="0.01"
              className="login-input"
              value={cantidad}
              onChange={(e) => setCantidad(e.target.value)}
              disabled={guardando}
              placeholder="0"
            />
          </label>

          <label className="login-label">
            Observaciones
            <input
              type="text"
              className="login-input"
              value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)}
              disabled={guardando}
              placeholder="Opcional"
            />
          </label>

          {error && <div className="login-error">{error}</div>}

          <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
            <button type="button" className="btn-secundario" onClick={onClose} disabled={guardando}>
              Cancelar
            </button>
            <button type="submit" className="login-btn" style={{ flex: 1 }} disabled={guardando}>
              {guardando ? 'Registrando...' : 'Registrar movimiento'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
