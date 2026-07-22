// frontend/src/components/CampanasScreen.tsx
//
// CRUD de Campañas — sin voz, sin IA. Acá el productor/agrónomo
// revisa las campañas (incluidas las creadas automáticamente al
// dar de alta un lote nuevo por voz, con cultivo OTRO y sin
// presupuesto) y carga el cultivo real, el presupuesto/ha y la
// fecha de cierre con tiempo y criterio.

import { useEffect, useState } from 'react'
import { api, CampanaItem, TipoCultivo } from '../lib/api'

const CULTIVOS: { valor: TipoCultivo; label: string }[] = [
  { valor: 'SOJA',          label: 'Soja' },
  { valor: 'MAIZ',          label: 'Maíz' },
  { valor: 'TRIGO',         label: 'Trigo' },
  { valor: 'GIRASOL',       label: 'Girasol' },
  { valor: 'SORGO',         label: 'Sorgo' },
  { valor: 'ALFALFA',       label: 'Alfalfa' },
  { valor: 'BOVINOS_CARNE', label: 'Bovinos (carne)' },
  { valor: 'BOVINOS_LECHE', label: 'Bovinos (leche)' },
  { valor: 'PORCINOS',      label: 'Porcinos' },
  { valor: 'OTRO',          label: 'Otro / sin definir' },
]

export default function CampanasScreen({ onCambio }: { onCambio?: () => void }) {
  const [campanas, setCampanas]     = useState<CampanaItem[]>([])
  const [filtro, setFiltro]         = useState<'activa' | 'finalizada' | 'todas'>('activa')
  const [cargando, setCargando]     = useState(true)
  const [error, setError]           = useState<string | null>(null)
  const [editando, setEditando]     = useState<CampanaItem | null>(null)

  async function cargar() {
    setCargando(true)
    setError(null)
    try {
      const data = await api.campanas.listar(filtro === 'todas' ? undefined : filtro)
      setCampanas(data)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar las campañas')
    } finally {
      setCargando(false)
    }
  }

  useEffect(() => { cargar() }, [filtro])

  async function handleGuardado() {
    setEditando(null)
    await cargar()
    onCambio?.()
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
          <div className="card-titulo" style={{ marginBottom: 0 }}>Campañas</div>
          <select
            value={filtro}
            onChange={e => setFiltro(e.target.value as any)}
            style={{ padding: '6px 10px', borderRadius: 6, border: '1px solid var(--borde)', fontSize: 13 }}
          >
            <option value="activa">Activas</option>
            <option value="finalizada">Finalizadas</option>
            <option value="todas">Todas</option>
          </select>
        </div>
        <p style={{ fontSize: 12, color: 'var(--polvo)', marginTop: 4, marginBottom: 12 }}>
          Acá cargás el cultivo real y el presupuesto de cada campaña. Los lotes creados por voz
          aparecen con cultivo "Otro" y sin presupuesto hasta que los edites.
        </p>

        {error && <div className="login-error" style={{ marginBottom: 12 }}>{error}</div>}

        <table className="tabla tabla-responsive">
          <thead>
            <tr>
              <th>Lote</th>
              <th>Campaña</th>
              <th>Cultivo</th>
              <th>Inicio</th>
              <th>Presupuesto/ha</th>
              <th>Estado</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {cargando ? (
              <tr><td colSpan={7} className="vacio">Cargando...</td></tr>
            ) : campanas.length === 0 ? (
              <tr><td colSpan={7} className="vacio">No hay campañas para este filtro</td></tr>
            ) : (
              campanas.map(c => (
                <tr key={c.id}>
                  <td data-label="Lote" style={{ fontWeight: 500 }}>{c.lote.nombre} ({c.lote.hectareas} ha)</td>
                  <td data-label="Campaña">{c.nombre}</td>
                  <td data-label="Cultivo">
                    {c.cultivo === 'OTRO'
                      ? <span className="badge badge-bajo">sin definir</span>
                      : CULTIVOS.find(cu => cu.valor === c.cultivo)?.label ?? c.cultivo}
                  </td>
                  <td data-label="Inicio" style={{ fontSize: 13, color: 'var(--polvo)' }}>
                    {new Date(c.fechaInicio).toLocaleDateString('es-AR')}
                  </td>
                  <td data-label="Presupuesto/ha">
                    <span className="num">{c.presupuesto != null ? `USD ${c.presupuesto}` : '—'}</span>
                  </td>
                  <td data-label="Estado">
                    {c.fechaFin
                      ? <span className="badge">finalizada</span>
                      : <span className="badge badge-bajo" style={{ background: '#E8F5E9', color: 'var(--pasto)' }}>activa</span>}
                  </td>
                  <td data-label="">
                    <button className="btn-secundario" style={{ padding: '5px 12px', fontSize: 12 }} onClick={() => setEditando(c)}>
                      Editar
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {editando && (
        <ModalEditarCampana
          campana={editando}
          onCerrar={() => setEditando(null)}
          onGuardado={handleGuardado}
        />
      )}
    </div>
  )
}

function ModalEditarCampana({
  campana,
  onCerrar,
  onGuardado,
}: {
  campana: CampanaItem
  onCerrar: () => void
  onGuardado: () => void
}) {
  const [nombre, setNombre]           = useState(campana.nombre)
  const [cultivo, setCultivo]         = useState<TipoCultivo>(campana.cultivo)
  const [presupuesto, setPresupuesto] = useState(campana.presupuesto != null ? String(campana.presupuesto) : '')
  const [guardando, setGuardando]     = useState(false)
  const [error, setError]             = useState<string | null>(null)

  async function guardar() {
    setGuardando(true)
    setError(null)
    try {
      await api.campanas.editar(campana.id, {
        nombre: nombre.trim() || undefined,
        cultivo,
        presupuesto: presupuesto.trim() ? parseFloat(presupuesto.replace(',', '.')) : null,
      })
      onGuardado()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar')
    } finally {
      setGuardando(false)
    }
  }

  async function cerrarCampana() {
    if (!confirm(`¿Cerrar la campaña "${campana.nombre}"? Se va a marcar como finalizada hoy.`)) return
    setGuardando(true)
    setError(null)
    try {
      await api.campanas.editar(campana.id, { fechaFin: new Date().toISOString() })
      onGuardado()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cerrar la campaña')
      setGuardando(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={() => { if (!guardando) onCerrar() }}>
      <div className="modal-card" onClick={e => e.stopPropagation()} style={{ maxWidth: 420 }}>
        <div className="grabar-titulo" style={{ marginBottom: 16 }}>
          Editar campaña — {campana.lote.nombre}
        </div>

        {error && <div className="login-error" style={{ marginBottom: 12 }}>{error}</div>}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--polvo)' }}>Nombre de la campaña</label>
            <input
              type="text"
              value={nombre}
              onChange={e => setNombre(e.target.value)}
              placeholder='Ej: "Soja 24/25"'
              style={{ width: '100%', padding: 10, borderRadius: 8, marginTop: 4 }}
            />
          </div>

          <div>
            <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--polvo)' }}>Cultivo</label>
            <select
              value={cultivo}
              onChange={e => setCultivo(e.target.value as TipoCultivo)}
              style={{ width: '100%', padding: 10, borderRadius: 8, marginTop: 4 }}
            >
              {CULTIVOS.map(c => (
                <option key={c.valor} value={c.valor}>{c.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--polvo)' }}>Presupuesto (USD/ha)</label>
            <input
              type="number"
              inputMode="decimal"
              value={presupuesto}
              onChange={e => setPresupuesto(e.target.value)}
              placeholder="Ej: 450"
              style={{ width: '100%', padding: 10, borderRadius: 8, marginTop: 4 }}
            />
            <div style={{ fontSize: 11, color: '#999', marginTop: 4 }}>
              Dejalo en blanco si todavía no definiste el presupuesto de esta campaña.
            </div>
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

        {!campana.fechaFin && (
          <button
            onClick={cerrarCampana}
            disabled={guardando}
            style={{
              width: '100%', marginTop: 10, background: 'none', border: 'none',
              color: 'var(--alerta)', fontSize: 12, cursor: 'pointer', textDecoration: 'underline',
            }}
          >
            Cerrar esta campaña (marcar como finalizada)
          </button>
        )}
      </div>
    </div>
  )
}
