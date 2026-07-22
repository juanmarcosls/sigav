// frontend/src/components/ComboboxDinamico.tsx
//
// Input con autocompletado dinámico contra /api/audio/opciones.
// Si hay coincidencia fuerte, se autoselecciona. Si no hay nada
// parecido, ofrece crear la entidad nueva con un mini-formulario.

import { useState, useEffect, useRef } from 'react'
import { BASE_URL } from '../lib/api'

type TipoEntidad = 'lote' | 'insumo' | 'deposito'

interface Coincidencia { id: string; nombre: string; score: number }

interface Props {
  tipo: TipoEntidad
  label: string
  valorInicialTexto?: string
  onSeleccionar: (id: string | null, nombre: string) => void
  disabled?: boolean
}

export default function ComboboxDinamico({ tipo, label, valorInicialTexto, onSeleccionar, disabled }: Props) {
  const [query, setQuery]                 = useState(valorInicialTexto ?? '')
  const [abierto, setAbierto]             = useState(false)
  const [coincidencias, setCoincidencias] = useState<Coincidencia[]>([])
  const [sugerirCrear, setSugerirCrear]   = useState(false)
  const [seleccionadoId, setSeleccionadoId] = useState<string | null>(null)
  const [cargando, setCargando]           = useState(false)
  const [modalCrear, setModalCrear]       = useState(false)

  const debounceRef  = useRef<ReturnType<typeof setTimeout>>()
  const inicializado = useRef(false)

 async function buscar(texto: string, autoSeleccionarFuerte: boolean) {
  setCargando(true)
  try {
    const token = localStorage.getItem('sigav_token')
    const res = await fetch(`${BASE_URL}/api/audio/opciones?tipo=${tipo}&texto=${encodeURIComponent(texto)}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    const data = await res.json()
    setCoincidencias(data.coincidencias ?? [])
    setSugerirCrear(!!data.sugerirCrear)
    if (autoSeleccionarFuerte && data.matchFuerte) {
      setSeleccionadoId(data.matchFuerte.id)
      setQuery(data.matchFuerte.nombre)
      onSeleccionar(data.matchFuerte.id, data.matchFuerte.nombre)
    } else if (autoSeleccionarFuerte && !data.matchFuerte) {
      // No hubo match automático: mostramos el dropdown para que el
      // usuario vea las sugerencias o la opción de crear, en vez de
      // dejar el campo con texto "fantasma" sin ID asociado.
      setAbierto(true)
    }
  } catch {
    setCoincidencias([])
  } finally {
    setCargando(false)
  }
}

  useEffect(() => {
    if (inicializado.current) return
    inicializado.current = true
    if (valorInicialTexto && valorInicialTexto.trim()) {
      buscar(valorInicialTexto, true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function onCambiarTexto(texto: string) {
    setQuery(texto)
    setSeleccionadoId(null)
    onSeleccionar(null, texto)
    setAbierto(true)
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => buscar(texto, false), 300)
  }

  function elegir(c: Coincidencia) {
    setSeleccionadoId(c.id)
    setQuery(c.nombre)
    setAbierto(false)
    onSeleccionar(c.id, c.nombre)
  }

  function alCrear(id: string, nombre: string) {
    setModalCrear(false)
    setSeleccionadoId(id)
    setQuery(nombre)
    onSeleccionar(id, nombre)
  }

  return (
    <div style={{ position: 'relative' }}>
      <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--polvo)' }}>{label}</label>
      <input
        type="text"
        value={query}
        disabled={disabled}
        autoComplete="off"
        onChange={e => onCambiarTexto(e.target.value)}
        onFocus={() => setAbierto(true)}
        onBlur={() => setTimeout(() => setAbierto(false), 150)}
        placeholder={`Escribí para buscar...`}
        style={{
  width: '100%', padding: 10, borderRadius: 8, marginTop: 4,
  border: seleccionadoId
    ? '1.5px solid var(--pasto)'
    : query.trim()
      ? '1.5px solid #E0A030'
      : '1px solid #ccc',
}}
      />

      {abierto && (coincidencias.length > 0 || sugerirCrear) && (
        <div style={{
          position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 20,
          background: 'white', border: '1px solid #ddd', borderRadius: 8,
          marginTop: 4, maxHeight: 220, overflowY: 'auto', boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
        }}>
          {cargando && <div style={{ padding: 10, fontSize: 13, color: '#999' }}>Buscando...</div>}
          {coincidencias.map(c => (
  <div
    key={c.id}
    onMouseDown={e => { e.preventDefault(); elegir(c) }}
    style={{ padding: '10px 12px', fontSize: 14, cursor: 'pointer', borderBottom: '1px solid #f0f0f0' }}
  >
              {c.nombre} {c.score > 0 && <span style={{ color: '#999', fontSize: 11 }}>({Math.round(c.score * 100)}% parecido)</span>}
            </div>
          ))}
          {sugerirCrear && query.trim() && (
  <div
    onMouseDown={e => { e.preventDefault(); setModalCrear(true) }}
              style={{ padding: '10px 12px', fontSize: 14, cursor: 'pointer', color: 'var(--pasto)', fontWeight: 600 }}
            >
              ➕ Crear "{query.trim()}"
            </div>
          )}
        </div>
      )}

      {modalCrear && (
        <ModalCrearEntidad
          tipo={tipo}
          nombreInicial={query.trim()}
          onCancelar={() => setModalCrear(false)}
          onCreado={alCrear}
        />
      )}
    </div>
  )
}

// ── Mini-formulario de creación, según el tipo de entidad ─────────
function ModalCrearEntidad({
  tipo, nombreInicial, onCancelar, onCreado,
}: {
  tipo: TipoEntidad
  nombreInicial: string
  onCancelar: () => void
  onCreado: (id: string, nombre: string) => void
}) {
  const [nombre, setNombre]           = useState(nombreInicial)
  const [campos, setCampos]           = useState<{ id: string; nombre: string }[]>([])
  const [campoId, setCampoId]         = useState('')
  const [campoCargado, setCampoCargado] = useState(false) // evita mostrar el select antes de saber cuántos campos hay
  const [hectareas, setHectareas]     = useState('')
  const [categoria, setCategoria]     = useState('OTRO')
  const [unidad, setUnidad]           = useState('UNIDADES')
  const [tipoDeposito, setTipoDeposito] = useState('OTRO')
  const [guardando, setGuardando]     = useState(false)
  const [error, setError]             = useState<string | null>(null)

  useEffect(() => {
    if (tipo === 'lote' || tipo === 'deposito') {
      const token = localStorage.getItem('sigav_token')
      fetch(`${BASE_URL}/api/audio/opciones/campos`, { headers: { Authorization: `Bearer ${token}` } })
        .then(r => r.json())
        .then((data: { id: string; nombre: string }[]) => {
          setCampos(data)
          // Si hay un solo campo, lo usamos directo sin pedirle que elija
          if (data.length === 1) setCampoId(data[0].id)
          setCampoCargado(true)
        })
        .catch(() => setCampoCargado(true))
    } else {
      setCampoCargado(true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tipo])

  async function guardar() {
    setError(null)
    if (!nombre.trim()) { setError('Poné un nombre'); return }

    let body: any = { nombre: nombre.trim() }
    if (tipo === 'lote') {
      if (!campoId) { setError('No hay ningún campo cargado todavía. Creá uno desde el dashboard primero.'); return }
      const h = parseFloat(hectareas.replace(',', '.'))
      if (!h || h <= 0) { setError('Ingresá las hectáreas'); return }
      body = { ...body, tipo: 'lote', campoId, hectareas: h }
    } else if (tipo === 'insumo') {
      body = { ...body, tipo: 'insumo', categoria, unidad }
    } else {
      body = { ...body, tipo: 'deposito', tipoDeposito, campoId: campoId || undefined }
    }

    setGuardando(true)
    try {
      const token = localStorage.getItem('sigav_token')
      const res = await fetch(`${BASE_URL}/api/audio/opciones/crear`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'No se pudo crear')
      onCreado(data.id, data.nombre)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear')
    } finally {
      setGuardando(false)
    }
  }

  const titulo = tipo === 'lote' ? 'Crear lote nuevo' : tipo === 'insumo' ? 'Crear insumo nuevo' : 'Crear depósito nuevo'
  const nombreCampoActual = campos.find(c => c.id === campoId)?.nombre

  return (
    <div
      onMouseDown={e => e.stopPropagation()}
      style={{
        position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 30,
        background: 'white', border: '1px solid #ddd', borderRadius: 10,
        marginTop: 4, padding: 16, boxShadow: '0 6px 20px rgba(0,0,0,0.15)',
      }}
    >
      <div style={{ fontWeight: 700, marginBottom: 10 }}>{titulo}</div>

      <input
        type="text"
        name="sigav-nombre-entidad"
        autoComplete="off"
        value={nombre}
        onChange={e => setNombre(e.target.value)}
        placeholder="Nombre"
        style={{ width: '100%', padding: 8, borderRadius: 6, marginBottom: 8 }}
      />

      {tipo === 'lote' && campoCargado && (
        <>
          {campos.length > 1 ? (
            <select value={campoId} onChange={e => setCampoId(e.target.value)} style={{ width: '100%', padding: 8, borderRadius: 6, marginBottom: 8 }}>
              <option value="">Elegí el campo...</option>
              {campos.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          ) : campos.length === 1 ? (
            <div style={{ fontSize: 13, color: '#666', marginBottom: 8 }}>
              📍 Campo: <strong>{nombreCampoActual}</strong>
            </div>
          ) : (
            <div style={{ fontSize: 13, color: '#B8860B', marginBottom: 8 }}>
              ⚠️ No hay ningún campo cargado. Creá uno primero desde el dashboard.
            </div>
          )}
          <input
            type="number" inputMode="decimal" value={hectareas} onChange={e => setHectareas(e.target.value)}
            placeholder="Hectáreas" style={{ width: '100%', padding: 8, borderRadius: 6, marginBottom: 8 }}
          />
        </>
      )}

      {tipo === 'insumo' && (
        <>
          <select value={categoria} onChange={e => setCategoria(e.target.value)} style={{ width: '100%', padding: 8, borderRadius: 6, marginBottom: 8 }}>
            <option value="COMBUSTIBLE">Combustible</option>
            <option value="AGROQUIMICO_HERBICIDA">Herbicida</option>
            <option value="AGROQUIMICO_INSECTICIDA">Insecticida</option>
            <option value="AGROQUIMICO_FUNGICIDA">Fungicida</option>
            <option value="FERTILIZANTE">Fertilizante</option>
            <option value="SEMILLA">Semilla</option>
            <option value="VETERINARIO">Veterinario</option>
            <option value="LUBRICANTE">Lubricante</option>
            <option value="REPUESTO">Repuesto</option>
            <option value="OTRO">Otro</option>
          </select>
          <select value={unidad} onChange={e => setUnidad(e.target.value)} style={{ width: '100%', padding: 8, borderRadius: 6, marginBottom: 8 }}>
            <option value="LITROS">Litros</option>
            <option value="KILOS">Kilos</option>
            <option value="GRAMOS">Gramos</option>
            <option value="TONELADAS">Toneladas</option>
            <option value="UNIDADES">Unidades</option>
            <option value="BOLSAS">Bolsas</option>
            <option value="METROS">Metros</option>
          </select>
        </>
      )}

      {tipo === 'deposito' && campoCargado && (
        <>
          <select value={tipoDeposito} onChange={e => setTipoDeposito(e.target.value)} style={{ width: '100%', padding: 8, borderRadius: 6, marginBottom: 8 }}>
            <option value="GALPON">Galpón</option>
            <option value="TANQUE_COMBUSTIBLE">Tanque de combustible</option>
            <option value="SILO">Silo</option>
            <option value="OTRO">Otro</option>
          </select>
          {campos.length > 1 && (
            <select value={campoId} onChange={e => setCampoId(e.target.value)} style={{ width: '100%', padding: 8, borderRadius: 6, marginBottom: 8 }}>
              <option value="">Sin campo asociado (opcional)</option>
              {campos.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          )}
        </>
      )}

      {error && <div className="login-error" style={{ marginBottom: 8 }}>{error}</div>}

      <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn-primario" style={{ flex: 1 }} onClick={guardar} disabled={guardando}>
          {guardando ? 'Creando...' : 'Crear'}
        </button>
        <button className="btn-secundario" style={{ flex: 1 }} onClick={onCancelar} disabled={guardando}>
          Cancelar
        </button>
      </div>
    </div>
  )
}