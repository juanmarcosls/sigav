// frontend/src/components/GestionUsuarios.tsx
import { useState, useEffect, FormEvent } from 'react'
import { api, UsuarioGestion, RolUsuario, getUsuarioActual } from '../lib/api'

const ETIQUETAS_ROL: Record<RolUsuario, string> = {
  ADMIN:    'Administrador',
  AGRONOMO: 'Agrónomo',
  OPERARIO: 'Operario',
  CONTABLE: 'Contable',
}

const COLOR_ROL: Record<RolUsuario, string> = {
  ADMIN:    'var(--tierra)',
  AGRONOMO: 'var(--pasto)',
  OPERARIO: 'var(--trigo)',
  CONTABLE: 'var(--polvo)',
}

export default function GestionUsuarios() {
  const [usuarios, setUsuarios]     = useState<UsuarioGestion[]>([])
  const [cargando, setCargando]     = useState(true)
  const [error, setError]           = useState<string | null>(null)
  const [modalAbierto, setModal]    = useState<'crear' | UsuarioGestion | null>(null)
  const [aprobandoId, setAprobandoId] = useState<string | null>(null)

  const miUsuarioId = getUsuarioActual()?.usuarioId

  function cargar() {
    setCargando(true)
    api.usuarios.listar()
      .then(setUsuarios)
      .catch((e) => setError(e instanceof Error ? e.message : 'Error al cargar usuarios'))
      .finally(() => setCargando(false))
  }
 useEffect(() => { cargar() }, [])

  async function handleDesactivar(usuario: UsuarioGestion) {
    if (!confirm(`¿Desactivar a ${usuario.nombre}? No podrá seguir usando WhatsApp ni el dashboard.`)) return
    try {
      await api.usuarios.desactivar(usuario.id)
      cargar()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'No se pudo desactivar')
    }
  }

  async function handleReactivar(usuario: UsuarioGestion) {
    try {
      await api.usuarios.editar(usuario.id, { activo: true })
      cargar()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'No se pudo reactivar')
    }
  }

  // Aprobar la solicitud de "olvidé mi PIN": el admin nunca ve ni
  // elige el PIN nuevo, solo confirma la identidad de la persona
  // (la conoce personalmente) y libera el campo para que el usuario
  // se fije uno propio en su próximo ingreso.
  async function handleAprobarReseteo(usuario: UsuarioGestion) {
    if (!confirm(`¿Confirmás que hablaste con ${usuario.nombre} y podés aprobar el reseteo de su PIN?`)) return
    setAprobandoId(usuario.id)
    try {
      const res = await api.usuarios.resetearPin(usuario.id)
      alert(res.mensaje)
      cargar()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'No se pudo aprobar el reseteo')
    } finally {
      setAprobandoId(null)
    }
  }

  if (cargando) return <div className="loading">Cargando usuarios...</div>
  if (error)    return <div className="loading" style={{ color: 'var(--alerta)' }}>Error: {error}</div>

  return (
    <div className="card">
      <div className="card-header-flex" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <div className="card-titulo" style={{ margin: 0 }}>Usuarios de la organización</div>
        <button className="btn-primario" onClick={() => setModal('crear')}>
          + Agregar usuario
        </button>
      </div>
<table className="tabla tabla-responsive">
        <thead>
          <tr>
            <th>Nombre</th>
            <th>Teléfono</th>
            <th>Rol</th>
            <th>Actividad</th>
            <th>Estado</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {usuarios.map(u => (
            <tr key={u.id} style={{ opacity: u.activo ? 1 : 0.5 }}>
              <td data-label="Nombre" style={{ fontWeight: 500 }}>
                {u.nombre} {u.id === miUsuarioId && <span style={{ fontSize: 11, color: 'var(--polvo)' }}>(tú)</span>}
                {u.pinResetSolicitado && (
                  <div style={{ marginTop: 4 }}>
                    <span className="badge badge-critico" style={{ fontSize: 10 }}>
                      🔔 Pidió resetear su PIN
                    </span>
                  </div>
                )}
              </td>
              <td data-label="Teléfono" className="num" style={{ fontSize: 13 }}>{u.telefono}</td>
              <td data-label="Rol">
                <span style={{ color: COLOR_ROL[u.rol], fontWeight: 500, fontSize: 13 }}>
                  {ETIQUETAS_ROL[u.rol]}
                </span>
              </td>
              <td data-label="Actividad" style={{ fontSize: 12, color: 'var(--polvo)' }}>
                {u.audiosEnviados} audios · {u.movimientos} movimientos
              </td>
              <td data-label="Estado">
                <span className={`badge ${u.activo ? 'badge-ok' : 'badge-critico'}`}>
                  {u.activo ? 'Activo' : 'Inactivo'}
                </span>
              </td>
              <td data-label="" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                {u.pinResetSolicitado && (
                  <button
                    className="btn-link"
                    style={{ color: 'var(--pasto)', fontWeight: 600 }}
                    onClick={() => handleAprobarReseteo(u)}
                    disabled={aprobandoId === u.id}
                  >
                    {aprobandoId === u.id ? 'Aprobando...' : 'Aprobar reseteo'}
                  </button>
                )}
                <button className="btn-link" onClick={() => setModal(u)}>Editar</button>
                {u.id !== miUsuarioId && (
                  u.activo
                    ? <button className="btn-link btn-link-rojo" onClick={() => handleDesactivar(u)}>Desactivar</button>
                    : <button className="btn-link" onClick={() => handleReactivar(u)}>Reactivar</button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
{modalAbierto && (
        <ModalUsuario
          usuario={modalAbierto === 'crear' ? null : modalAbierto}
          onClose={() => setModal(null)}
          onGuardado={() => { setModal(null); cargar() }}
        />
      )}
    </div>
  )
}

// ── Modal de creación / edición ────────────────────────────────────
function ModalUsuario({
  usuario, onClose, onGuardado,
}: {
  usuario: UsuarioGestion | null
  onClose: () => void
  onGuardado: () => void
}) {
  const esEdicion = usuario !== null

  const [nombre, setNombre]     = useState(usuario?.nombre ?? '')
  const [telefono, setTelefono] = useState(usuario?.telefono ?? '')
  const [email, setEmail]       = useState(usuario?.email ?? '')
  const [rol, setRol]           = useState<RolUsuario>(usuario?.rol ?? 'OPERARIO')
  const [guardando, setGuardando] = useState(false)
  const [error, setError]         = useState<string | null>(null)
async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)

    if (nombre.trim().length < 2) return setError('El nombre es muy corto')
    if (!esEdicion && telefono.trim().length !== 10) return setError('Ingresá característica y número, sin 0 ni 15 (10 dígitos)')

    setGuardando(true)
    try {
      if (esEdicion) {
        await api.usuarios.editar(usuario.id, { nombre, email: email || undefined, rol })
      } else {
        await api.usuarios.crear({ nombre, telefono: telefono.trim(), email: email || undefined, rol })
      }
      onGuardado()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <h3 className="modal-titulo">{esEdicion ? 'Editar usuario' : 'Nuevo usuario'}</h3>

        <form onSubmit={handleSubmit} className="login-form">
          <label className="login-label">
            Nombre
            <input
              type="text"
              className="login-input"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              disabled={guardando}
              autoFocus
            />
          </label>
<label className="login-label">
            Teléfono (WhatsApp)
            <input
              type="tel"
              className="login-input"
              placeholder="3576525212"
              value={telefono}
              onChange={(e) => setTelefono(e.target.value.replace(/[^0-9]/g, ''))}
              disabled={guardando || esEdicion}
              maxLength={10}
              style={esEdicion ? { opacity: 0.6 } : undefined}
            />
            {esEdicion ? (
              <span style={{ fontSize: 11, color: 'var(--polvo)' }}>
                El teléfono no se puede modificar — es el identificador único en WhatsApp
              </span>
            ) : (
              <span style={{ fontSize: 11, color: 'var(--polvo)' }}>
                Solo característica y número, sin 0, sin 15 y sin código de país (ej: 3576525212)
              </span>
            )}
          </label>

          <label className="login-label">
            Email (opcional)
            <input
              type="email"
              className="login-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={guardando}
            />
          </label>

          <label className="login-label">
            Rol
            <select
              className="login-input"
              value={rol}
              onChange={(e) => setRol(e.target.value as RolUsuario)}
              disabled={guardando}
            >
              <option value="OPERARIO">Operario — carga datos por WhatsApp</option>
              <option value="AGRONOMO">Agrónomo — gestión técnica de lotes</option>
              <option value="CONTABLE">Contable — solo lectura de reportes</option>
              <option value="ADMIN">Administrador — acceso total</option>
            </select>
          </label>
{error && <div className="login-error">{error}</div>}

          <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
            <button type="button" className="btn-secundario" onClick={onClose} disabled={guardando}>
              Cancelar
            </button>
            <button type="submit" className="login-btn" style={{ flex: 1 }} disabled={guardando}>
              {guardando ? 'Guardando...' : esEdicion ? 'Guardar cambios' : 'Crear usuario'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
