// frontend/src/components/StockCombustibleScreen.tsx
//
// Vista de tanques de combustible con % de ocupacion. No agrega
// stock nuevo -- reutiliza el StockActual de siempre para insumos
// categoria COMBUSTIBLE. Solo agrega la capacidad del tanque y
// una barra visual de cuanto queda.

import { useEffect, useState } from 'react'
import { api, TanqueCombustible } from '../lib/api'

function colorBarra(pct: number) {
  if (pct < 20) return 'var(--alerta)'
  if (pct < 50) return 'var(--trigo)'
  return 'var(--pasto)'
}

export default function StockCombustibleScreen() {
  const [tanques, setTanques]     = useState<TanqueCombustible[]>([])
  const [cargando, setCargando]   = useState(true)
  const [error, setError]         = useState<string | null>(null)
  const [editando, setEditando]   = useState<TanqueCombustible | null>(null)

  async function cargar() {
    setCargando(true)
    setError(null)
    try {
      const data = await api.combustible.tanques()
      setTanques(data)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar los tanques')
    } finally {
      setCargando(false)
    }
  }

  useEffect(() => { cargar() }, [])

  if (cargando) return <div className="loading">Cargando tanques...</div>

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {error && <div className="login-error">{error}</div>}

      {tanques.length === 0 ? (
        <div className="card">
          <div className="vacio">
            No hay depósitos tipo "Tanque de combustible" cargados todavía.
            Se crean desde el formulario de confirmación de un ingreso por voz,
            o desde el combobox de depósito, eligiendo el tipo correspondiente.
          </div>
        </div>
      ) : (
        <div className="grid-2">
          {tanques.map(t => (
            <div className="card" key={t.id}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <div className="card-titulo" style={{ marginBottom: 0 }}>{t.nombre}</div>
                <button className="btn-link" onClick={() => setEditando(t)}>
                  {t.capacidadLitros ? 'Editar capacidad' : 'Cargar capacidad'}
                </button>
              </div>

              {t.capacidadLitros ? (
                <>
                  <div style={{
                    width: '100%', height: 28, borderRadius: 8, background: 'var(--cielo)',
                    overflow: 'hidden', border: '1px solid var(--borde)', position: 'relative',
                  }}>
                    <div style={{
                      width: `${Math.min(t.porcentajeOcupacion ?? 0, 100)}%`,
                      height: '100%',
                      background: colorBarra(t.porcentajeOcupacion ?? 0),
                      transition: 'width 0.3s',
                    }} />
                    <span style={{
                      position: 'absolute', inset: 0, display: 'flex', alignItems: 'center',
                      justifyContent: 'center', fontSize: 12, fontWeight: 700, color: '#1A1A1A',
                    }}>
                      {t.porcentajeOcupacion}%
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8, fontSize: 13 }}>
                    <span className="num">{t.litrosActuales.toLocaleString('es-AR')} L actuales</span>
                    <span className="num" style={{ color: 'var(--polvo)' }}>{t.capacidadLitros.toLocaleString('es-AR')} L capacidad</span>
                  </div>
                  {t.alertaBajo && (
                    <div className="badge badge-critico" style={{ marginTop: 8, display: 'inline-block' }}>
                      ⚠️ Nivel bajo
                    </div>
                  )}
                </>
              ) : (
                <div className="vacio" style={{ padding: '12px 0' }}>
                  Cargá la capacidad del tanque para ver el % de ocupación.
                  Stock actual: <strong>{t.litrosActuales.toLocaleString('es-AR')} L</strong>
                </div>
              )}

              {t.insumos.length > 1 && (
                <div style={{ fontSize: 12, color: 'var(--polvo)', marginTop: 10 }}>
                  {t.insumos.map((i, idx) => (
                    <div key={idx}>{i.nombre}: {i.cantidad} {i.unidad.toLowerCase()}</div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {editando && (
        <ModalCapacidad
          tanque={editando}
          onCerrar={() => setEditando(null)}
          onGuardado={() => { setEditando(null); cargar() }}
        />
      )}
    </div>
  )
}

function ModalCapacidad({
  tanque, onCerrar, onGuardado,
}: {
  tanque: TanqueCombustible
  onCerrar: () => void
  onGuardado: () => void
}) {
  const [capacidad, setCapacidad] = useState(tanque.capacidadLitros != null ? String(tanque.capacidadLitros) : '')
  const [guardando, setGuardando] = useState(false)
  const [error, setError]         = useState<string | null>(null)

  async function guardar() {
    const num = parseFloat(capacidad.replace(',', '.'))
    if (!num || num <= 0) { setError('Ingresá una capacidad válida en litros'); return }

    setGuardando(true)
    setError(null)
    try {
      await api.combustible.editarCapacidad(tanque.id, num)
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
          Capacidad — {tanque.nombre}
        </div>

        {error && <div className="login-error" style={{ marginBottom: 12 }}>{error}</div>}

        <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--polvo)' }}>Capacidad total (litros)</label>
        <input
          type="number"
          inputMode="decimal"
          value={capacidad}
          onChange={e => setCapacidad(e.target.value)}
          placeholder="Ej: 5000"
          style={{ width: '100%', padding: 10, borderRadius: 8, marginTop: 4 }}
        />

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
