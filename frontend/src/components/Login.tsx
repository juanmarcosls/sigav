// frontend/src/components/Login.tsx
import { useState, FormEvent } from 'react'
import { api } from '../lib/api'

interface LoginProps {
  onLoginExitoso: () => void
}

export default function Login({ onLoginExitoso }: LoginProps) {
  const [telefono, setTelefono] = useState('')
  const [pin, setPin]           = useState('')
  const [cargando, setCargando] = useState(false)
  const [error, setError]       = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)

    // Validaciones simples antes de llamar a la API
    if (telefono.trim().length < 10) {
      setError('Ingresá el número completo con código de país (ej: 5493516000000)')
      return
    }
    if (pin.length !== 6) {
      setError('El PIN debe tener 6 dígitos')
      return
    }

    setCargando(true)
    try {
      const { token } = await api.auth.login(telefono.trim(), pin)
      localStorage.setItem('sigav_token', token)
      onLoginExitoso()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo iniciar sesión')
    } finally {
      setCargando(false)
    }
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-logo">
          <h1>SIGAV</h1>
          <span>Gestión agropecuaria por voz</span>
        </div>

        <form onSubmit={handleSubmit} className="login-form">
          <label className="login-label">
            Teléfono (WhatsApp)
            <input
              type="tel"
              className="login-input"
              placeholder="5493516000000"
              value={telefono}
              onChange={(e) => setTelefono(e.target.value.replace(/[^0-9]/g, ''))}
              autoFocus
              disabled={cargando}
            />
          </label>

          <label className="login-label">
            PIN (6 dígitos)
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              className="login-input"
              placeholder="••••••"
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/[^0-9]/g, ''))}
              disabled={cargando}
            />
          </label>

          {error && <div className="login-error">{error}</div>}

          <button type="submit" className="login-btn" disabled={cargando}>
            {cargando ? 'Ingresando...' : 'Ingresar'}
          </button>
        </form>

        <p className="login-ayuda">
          Usá el mismo número de WhatsApp registrado en el sistema.
        </p>
      </div>
    </div>
  )
}
