// frontend/src/components/Login.tsx
//
// Flujo de 3 pasos:
// 1. Ingresas caracteristica + numero (sin 0, sin 15, sin +54) -> verificamos si existe
// 2a. Si existe -> pedimos el PIN -> login
// 2b. Si no existe -> pedimos nombre + PIN nuevo -> registro automatico
//
// El backend normaliza el numero (agrega 549 y guarda siempre en el
// mismo formato), asi que el usuario solo tiene que escribir los 10
// digitos de su caracteristica + numero, tal cual figura en su tarjeta
// SIM o como se lo diria a alguien por telefono localmente.

import { useState, FormEvent, useRef, useEffect } from 'react'
import { api } from '../lib/api'

type Paso = 'telefono' | 'pin-login' | 'registro' | 'reseteo-solicitado'

export default function Login({ onLoginExitoso }: { onLoginExitoso: () => void }) {
  const [paso, setPaso]           = useState<Paso>('telefono')
  const [telefono, setTelefono]   = useState('')
  const [nombre, setNombre]       = useState('')
  const [pin, setPin]             = useState(['', '', '', '', '', ''])
  const [cargando, setCargando]   = useState(false)
  const [error, setError]         = useState<string | null>(null)
  const [nombreExistente, setNombreExistente] = useState('')

  const inputRefs = useRef<(HTMLInputElement | null)[]>([])

  useEffect(() => {
    // Foco automatico en el primer input de PIN al cambiar de paso
    if (paso !== 'telefono') {
      setTimeout(() => inputRefs.current[0]?.focus(), 100)
    }
  }, [paso])

  const pinCompleto = pin.join('')

  function handlePinChange(index: number, value: string) {
    if (!/^\d*$/.test(value)) return // Solo numeros
    const nuevoPIN = [...pin]
    nuevoPIN[index] = value.slice(-1)
    setPin(nuevoPIN)
    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus()
    }
  }

  function handlePinKeyDown(index: number, e: React.KeyboardEvent) {
    if (e.key === 'Backspace' && !pin[index] && index > 0) {
      inputRefs.current[index - 1]?.focus()
    }
  }

  async function handleTelefono(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const tel = telefono.replace(/[^0-9]/g, '')
    if (tel.length !== 10) {
      setError('Ingresá tu característica y número, sin 0 ni 15 (10 dígitos en total). Ej: 3576525212')
      return
    }
    setCargando(true)
    try {
      const res = await api.auth.existeTelefono(tel)
      if (!res.existe) {
        setPaso('registro')
      } else if (!res.activo) {
        setError(res.mensaje ?? 'Tu cuenta está desactivada. Contactá al administrador.')
      } else {
        setNombreExistente(res.nombre ?? '')
        setPaso('pin-login')
      }
    } catch {
      setError('No se pudo verificar el número. Verificá tu conexión.')
    } finally {
      setCargando(false)
    }
  }

  async function handleLogin(e: FormEvent) {
    e.preventDefault()
    if (pinCompleto.length < 6) return
    setError(null)
    setCargando(true)
    try {
      const res = await api.auth.login(telefono.replace(/[^0-9]/g, ''), pinCompleto)
      localStorage.setItem('sigav_token', res.token)
      onLoginExitoso()
    } catch {
      setError('PIN incorrecto. Verificá e intentá de nuevo.')
      setPin(['', '', '', '', '', ''])
      setTimeout(() => inputRefs.current[0]?.focus(), 50)
    } finally {
      setCargando(false)
    }
  }

  async function handleSolicitarReseteo() {
    setError(null)
    setCargando(true)
    try {
      await api.auth.solicitarReseteo(telefono.replace(/[^0-9]/g, ''))
      setPaso('reseteo-solicitado')
    } catch {
      // Igual mostramos el mismo mensaje generico -- no filtramos
      // si el numero existe o no en el sistema.
      setPaso('reseteo-solicitado')
    } finally {
      setCargando(false)
    }
  }

  async function handleRegistro(e: FormEvent) {
    e.preventDefault()
    if (!nombre.trim() || pinCompleto.length < 6) return
    setError(null)
    setCargando(true)
    try {
      const res = await api.auth.registro({
        telefono: telefono.replace(/[^0-9]/g, ''),
        nombre:   nombre.trim(),
        pin:      pinCompleto,
      })
      localStorage.setItem('sigav_token', res.token)
      onLoginExitoso()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo completar el registro.')
    } finally {
      setCargando(false)
    }
  }

  return (
    <div className="login-page">
      <div className="login-card">

        {/* Logo */}
        <div style={{ textAlign: 'center', marginBottom: 28 }}>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 32, fontWeight: 800, color: 'var(--tierra)', letterSpacing: -1 }}>
            SIGAV
          </div>
          <div style={{ fontSize: 12, color: 'var(--polvo)', letterSpacing: 2, textTransform: 'uppercase', marginTop: 2 }}>
            Gestión Agropecuaria
          </div>
        </div>

        {/* -- Paso 1: Telefono ------------------------------- */}
        {paso === 'telefono' && (
          <form onSubmit={handleTelefono} className="login-form">
            <div style={{ fontSize: 18, fontWeight: 600, color: 'var(--tierra)', marginBottom: 6, textAlign: 'center' }}>
              Ingresá tu número de celular
            </div>
            <div style={{ fontSize: 13, color: 'var(--polvo)', textAlign: 'center', marginBottom: 20 }}>
              Solo característica y número — sin el 0, sin el 15 y sin el código de país
            </div>

            <label className="login-label">
              Número de WhatsApp
              <input
                type="tel"
                className="login-input"
                placeholder="3576525212"
                value={telefono}
                onChange={(e) => setTelefono(e.target.value.replace(/[^0-9]/g, ''))}
                disabled={cargando}
                autoFocus
                inputMode="numeric"
                maxLength={10}
              />
            </label>

            <div style={{ fontSize: 11, color: 'var(--polvo)', marginTop: -8, marginBottom: 16 }}>
              Ejemplo: si tu celular es 0351 15-555555, escribí solo 3515555555
            </div>

            {error && <div className="login-error">{error}</div>}

            <button type="submit" className="login-btn" disabled={cargando || telefono.length !== 10}>
              {cargando ? 'Verificando...' : 'Continuar →'}
            </button>
          </form>
        )}

        {/* -- Paso 2a: PIN de login --------------------------- */}
        {paso === 'pin-login' && (
          <form onSubmit={handleLogin} className="login-form">
            <div style={{ fontSize: 18, fontWeight: 600, color: 'var(--tierra)', marginBottom: 4, textAlign: 'center' }}>
              Hola, {nombreExistente} 👋
            </div>
            <div style={{ fontSize: 13, color: 'var(--polvo)', textAlign: 'center', marginBottom: 24 }}>
              Ingresá tu PIN de 6 dígitos
            </div>

            <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginBottom: 20 }}>
              {pin.map((d, i) => (
                <input
                  key={i}
                  ref={(el) => { inputRefs.current[i] = el }}
                  type="tel"
                  inputMode="numeric"
                  maxLength={1}
                  value={d}
                  onChange={(e) => handlePinChange(i, e.target.value)}
                  onKeyDown={(e) => handlePinKeyDown(i, e)}
                  disabled={cargando}
                  style={{
                    width: 44, height: 54, textAlign: 'center', fontSize: 22, fontWeight: 700,
                    border: '2px solid var(--borde)', borderRadius: 8, fontFamily: 'var(--font-data)',
                    background: d ? 'var(--cielo)' : 'var(--blanco)',
                    borderColor: d ? 'var(--pasto)' : 'var(--borde)',
                    outline: 'none', color: 'var(--tierra)',
                  }}
                />
              ))}
            </div>

            {error && <div className="login-error">{error}</div>}

            <button type="submit" className="login-btn" disabled={cargando || pinCompleto.length < 6}>
              {cargando ? 'Ingresando...' : 'Ingresar'}
            </button>

            <button type="button" className="grabar-cancelar" style={{ marginTop: 12, display: 'block', width: '100%' }} onClick={() => { setPaso('telefono'); setPin(['','','','','','']); setError(null) }}>
              ← Cambiar número
            </button>

            <button
              type="button"
              onClick={handleSolicitarReseteo}
              disabled={cargando}
              style={{
                marginTop: 8, display: 'block', width: '100%', textAlign: 'center',
                background: 'none', border: 'none', color: 'var(--polvo)',
                fontSize: 12, cursor: 'pointer', textDecoration: 'underline',
              }}
            >
              ¿Olvidaste tu PIN?
            </button>
          </form>
        )}

        {/* -- Paso 2b: Registro nuevo ------------------------- */}
        {paso === 'registro' && (
          <form onSubmit={handleRegistro} className="login-form">
            <div style={{ fontSize: 18, fontWeight: 600, color: 'var(--tierra)', marginBottom: 4, textAlign: 'center' }}>
              ¡Bienvenido! 🌾
            </div>
            <div style={{ fontSize: 13, color: 'var(--polvo)', textAlign: 'center', marginBottom: 20 }}>
              Primera vez en el sistema. Completá tus datos para registrarte.
            </div>

            <label className="login-label">
              Tu nombre
              <input
                type="text"
                className="login-input"
                placeholder="Ej: Juan Marcos"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                disabled={cargando}
                autoFocus
              />
            </label>

            <label className="login-label">
              Elegí un PIN de 6 dígitos
              <div style={{ fontSize: 11, color: 'var(--polvo)', marginBottom: 8 }}>
                Lo vas a usar cada vez que ingreses al sistema. No lo olvides.
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
                {pin.map((d, i) => (
                  <input
                    key={i}
                    ref={(el) => { inputRefs.current[i] = el }}
                    type="tel"
                    inputMode="numeric"
                    maxLength={1}
                    value={d}
                    onChange={(e) => handlePinChange(i, e.target.value)}
                    onKeyDown={(e) => handlePinKeyDown(i, e)}
                    disabled={cargando}
                    style={{
                      width: 44, height: 54, textAlign: 'center', fontSize: 22, fontWeight: 700,
                      border: '2px solid var(--borde)', borderRadius: 8, fontFamily: 'var(--font-data)',
                      background: d ? 'var(--cielo)' : 'var(--blanco)',
                      borderColor: d ? 'var(--pasto)' : 'var(--borde)',
                      outline: 'none', color: 'var(--tierra)',
                    }}
                  />
                ))}
              </div>
            </label>

            {error && <div className="login-error">{error}</div>}

            <button type="submit" className="login-btn" disabled={cargando || !nombre.trim() || pinCompleto.length < 6}>
              {cargando ? 'Registrando...' : 'Crear cuenta e ingresar'}
            </button>

            <button type="button" className="grabar-cancelar" style={{ marginTop: 12, display: 'block', width: '100%' }} onClick={() => { setPaso('telefono'); setPin(['','','','','','']); setError(null) }}>
              ← Cambiar número
            </button>
          </form>
        )}

        {/* -- Paso: reseteo solicitado ------------------------ */}
        {paso === 'reseteo-solicitado' && (
          <div className="login-form">
            <div style={{ fontSize: 18, fontWeight: 600, color: 'var(--tierra)', marginBottom: 4, textAlign: 'center' }}>
              📨 Solicitud enviada
            </div>
            <div style={{ fontSize: 13, color: 'var(--polvo)', textAlign: 'center', marginBottom: 20, lineHeight: 1.6 }}>
              Si tu número está registrado, un administrador va a habilitarte
              para elegir un PIN nuevo. Avisale personalmente para que lo
              apruebe más rápido — mientras tanto tu cuenta actual sigue intacta.
            </div>
            <button
              type="button"
              className="login-btn"
              onClick={() => { setPaso('telefono'); setTelefono(''); setPin(['','','','','','']); setError(null) }}
            >
              Volver al inicio
            </button>
          </div>
        )}

        <div className="login-ayuda" style={{ marginTop: 20, fontSize: 11 }}>
          SIGAV · Córdoba, Argentina
        </div>
      </div>
    </div>
  )
}
