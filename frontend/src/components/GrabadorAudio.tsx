// frontend/src/components/GrabadorAudio.tsx
//
// Botón flotante que abre un modal para grabar audio directamente
// desde el navegador. Al terminar, manda el audio al backend para
// que Gemini lo transcriba y extraiga los datos automáticamente.

import { useState, useRef, useEffect } from 'react'
import { BASE_URL } from '../lib/api'

type Estado =
  | 'idle'          // Esperando que el usuario toque el botón
  | 'grabando'      // Micrófono activo, grabando
  | 'procesando'    // Audio enviado, esperando respuesta de Gemini
  | 'resultado'     // Gemini respondió, mostrando resultado
  | 'error'         // Algo falló

interface Resultado {
  ok:            boolean
  transcripcion: string
  mensaje:       string
  datos?:        any
  advertencias?: string[]
  requiereConfirmacion?: boolean
  audioId?:      string
}

export default function GrabadorAudio({ onRegistrado }: { onRegistrado?: () => void }) {
  const [abierto, setAbierto]         = useState(false)
  const [estado, setEstado]           = useState<Estado>('idle')
  const [segundos, setSegundos]       = useState(0)
  const [resultado, setResultado]     = useState<Resultado | null>(null)
  const [error, setError]             = useState<string | null>(null)
  const [confirmando, setConfirmando] = useState(false)

  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef        = useRef<Blob[]>([])
  const timerRef         = useRef<ReturnType<typeof setInterval>>()
  const streamRef        = useRef<MediaStream | null>(null)

  // Limpiar recursos al cerrar
  useEffect(() => {
    if (!abierto) {
      limpiar()
    }
  }, [abierto])

  function limpiar() {
    if (timerRef.current) clearInterval(timerRef.current)
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop())
      streamRef.current = null
    }
    mediaRecorderRef.current = null
    chunksRef.current = []
    setEstado('idle')
    setSegundos(0)
    setResultado(null)
    setError(null)
  }

  async function iniciarGrabacion() {
    try {
      setError(null)
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream

      // Detectar el mejor formato soportado por el navegador
      const mimeType = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/ogg;codecs=opus',
        'audio/ogg',
        'audio/mp4',
      ].find(t => MediaRecorder.isTypeSupported(t)) ?? ''

      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
      mediaRecorderRef.current = recorder
      chunksRef.current = []

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data)
      }

      recorder.onstop = () => enviarAudio()

      recorder.start(250) // chunk cada 250ms
      setEstado('grabando')

      // Contador de segundos
      timerRef.current = setInterval(() => setSegundos(s => s + 1), 1000)

    } catch (err) {
      setError('No se pudo acceder al micrófono. Verificá los permisos del navegador.')
      setEstado('error')
    }
  }

  function detenerGrabacion() {
    if (mediaRecorderRef.current && estado === 'grabando') {
      mediaRecorderRef.current.stop()
      if (timerRef.current) clearInterval(timerRef.current)
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(t => t.stop())
      }
      setEstado('procesando')
    }
  }

  async function enviarAudio() {
    const chunks  = chunksRef.current
    if (!chunks.length) {
      setError('No se grabó ningún audio.')
      setEstado('error')
      return
    }

    const mimeType = mediaRecorderRef.current?.mimeType ?? 'audio/webm'
    const blob     = new Blob(chunks, { type: mimeType })

    try {
      const token = localStorage.getItem('sigav_token')
      const res = await fetch(`${BASE_URL}/api/audio/procesar`, {
        method: 'POST',
        headers: {
          'Content-Type':  mimeType,
          'Authorization': `Bearer ${token}`,
        },
        body: blob,
      })

      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error ?? `Error ${res.status}`)
      }

      setResultado(data)
      setEstado('resultado')

      // Si se registró exitosamente, notificamos al padre para recargar datos
      if (data.ok && onRegistrado) {
        setTimeout(onRegistrado, 1500)
      }

    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al procesar el audio')
      setEstado('error')
    }
  }

  async function confirmarRegistro() {
    if (!resultado?.audioId) return
    setConfirmando(true)
    try {
      const token = localStorage.getItem('sigav_token')
      const res = await fetch(`${BASE_URL}/api/audio/confirmar`, {
        method: 'POST',
        headers: {
          'Content-Type':  'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({ audioId: resultado.audioId }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? `Error ${res.status}`)

      setResultado({ ...resultado, ok: true, mensaje: data.mensaje, requiereConfirmacion: false })
      if (onRegistrado) setTimeout(onRegistrado, 1500)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo confirmar el registro')
      setEstado('error')
    } finally {
      setConfirmando(false)
    }
  }

  function formatearTiempo(seg: number) {
    const m = Math.floor(seg / 60).toString().padStart(2, '0')
    const s = (seg % 60).toString().padStart(2, '0')
    return `${m}:${s}`
  }

  return (
    <>
      {/* ── Botón flotante ─────────────────────────────────────── */}
      <button
        className="fab-grabar"
        onClick={() => setAbierto(true)}
        title="Grabar registro de voz"
        aria-label="Grabar registro de voz"
      >
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
          <path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/>
          <path d="M19 10v2a7 7 0 01-14 0v-2"/>
          <line x1="12" y1="19" x2="12" y2="23"/>
          <line x1="8" y1="23" x2="16" y2="23"/>
        </svg>
      </button>

      {/* ── Modal ──────────────────────────────────────────────── */}
      {abierto && (
        <div className="modal-overlay" onClick={() => { if (estado !== 'grabando' && estado !== 'procesando') setAbierto(false) }}>
          <div className="modal-card grabar-card" onClick={e => e.stopPropagation()}>

            {/* Idle — ejemplos + botón de grabar */}
            {estado === 'idle' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="grabar-titulo" style={{ textAlign: 'center' }}>🎙️ Registrar por voz</div>

                {/* Tips de cómo hablar */}
                <div style={{ background: '#E8F5E9', borderRadius: 8, padding: '10px 14px' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, color: 'var(--pasto)', marginBottom: 6 }}>✅ Decí claramente</div>
                  <div style={{ fontSize: 13, color: '#1A1A1A', lineHeight: 1.7 }}>
                    • <strong>Qué</strong> hiciste (tiramos, aplicamos, cargamos)<br/>
                    • <strong>Cuánto</strong> (litros, kilos, bolsas)<br/>
                    • <strong>Qué insumo</strong> (gasoil, glifosato, urea...)<br/>
                    • <strong>En qué lote</strong> (El Tala, La Paloma...)
                  </div>
                </div>

                {/* Ejemplos de frases */}
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, color: 'var(--polvo)', marginBottom: 8 }}>Ejemplos de frases</div>
                  {[
                    { emoji: '⛽', frase: '"Tiramos 500 litros de gasoil en El Tala"' },
                    { emoji: '🌿', frase: '"Aplicamos 2 litros por hectárea de glifosato en las 80 has de La Paloma"' },
                    { emoji: '🌾', frase: '"Le pusimos 150 kilos de urea por hectárea en Lote Norte"' },
                    { emoji: '📦', frase: '"Entraron 200 litros de glifosato al galpón"' },
                  ].map((ej, i) => (
                    <div key={i} style={{
                      background: 'var(--cielo)', borderRadius: 6, padding: '8px 12px',
                      marginBottom: 6, fontSize: 13, color: 'var(--surco)', lineHeight: 1.4,
                    }}>
                      {ej.emoji} <em>{ej.frase}</em>
                    </div>
                  ))}
                </div>

                {/* Lo que NO hay que decir */}
                <div style={{ background: '#FFF8E1', borderRadius: 8, padding: '10px 14px' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, color: '#B8860B', marginBottom: 4 }}>⚠️ Evitá</div>
                  <div style={{ fontSize: 12, color: '#5D4E00', lineHeight: 1.6 }}>
                    Mensajes muy cortos ("gasoil en el tala"), sin cantidad ni insumo claro, o mucho ruido de fondo.
                  </div>
                </div>

                <button className="grabar-btn-grande" onClick={iniciarGrabacion} style={{ width: '100%', borderRadius: 12, height: 64, fontSize: 15 }}>
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/>
                    <path fill="none" stroke="currentColor" strokeWidth="2" d="M19 10v2a7 7 0 01-14 0v-2M12 19v4M8 23h8"/>
                  </svg>
                  Empezar a grabar
                </button>
                <button className="grabar-cancelar" onClick={() => setAbierto(false)}>Cancelar</button>
              </div>
            )}

            {/* Grabando */}
            {estado === 'grabando' && (
              <div className="grabar-centro">
                <div className="grabar-titulo">Grabando...</div>
                <div className="grabar-pulso">
                  <div className="grabar-onda"/>
                  <svg width="48" height="48" viewBox="0 0 24 24" fill="var(--alerta)" style={{ position: 'relative', zIndex: 1 }}>
                    <path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/>
                  </svg>
                </div>
                <div className="grabar-timer">{formatearTiempo(segundos)}</div>
                <p className="grabar-subtitulo">Hablá con claridad</p>
                <button className="grabar-btn-detener" onClick={detenerGrabacion}>
                  ⬛ Terminar grabación
                </button>
              </div>
            )}

            {/* Procesando */}
            {estado === 'procesando' && (
              <div className="grabar-centro">
                <div className="grabar-titulo">Procesando...</div>
                <div className="grabar-spinner"/>
                <p className="grabar-subtitulo">Gemini está transcribiendo y extrayendo los datos</p>
              </div>
            )}

            {/* Resultado */}
            {estado === 'resultado' && resultado && (
              <div className="grabar-resultado">
                <div className="grabar-titulo">{resultado.ok ? '✅ Registrado' : '❓ Revisá los datos'}</div>

                {resultado.transcripcion && (
                  <div className="grabar-transcripcion">
                    <span className="grabar-label">Lo que dijiste:</span>
                    <em>"{resultado.transcripcion}"</em>
                  </div>
                )}

                <div className={`grabar-mensaje ${resultado.ok ? 'grabar-ok' : 'grabar-advertencia'}`}>
                  {resultado.mensaje}
                </div>

                {resultado.advertencias?.filter(Boolean).map((a, i) => (
                  <div key={i} className="grabar-aviso">⚠️ {a}</div>
                ))}

                <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
                  {!resultado.ok && resultado.requiereConfirmacion && (
                    <>
                      <button className="btn-primario" style={{ flex: 1 }} onClick={confirmarRegistro} disabled={confirmando}>
                        {confirmando ? 'Guardando...' : '✅ Confirmar'}
                      </button>
                      <button className="btn-secundario" style={{ flex: 1 }} onClick={limpiar} disabled={confirmando}>
                        Reintentar
                      </button>
                    </>
                  )}
                  <button
                    className={resultado.ok ? 'btn-primario' : 'btn-secundario'}
                    style={{ flex: 1 }}
                    onClick={() => setAbierto(false)}
                    disabled={confirmando}
                  >
                    {resultado.ok ? 'Cerrar' : 'Cancelar'}
                  </button>
                </div>
              </div>
            )}

            {/* Error */}
            {estado === 'error' && (
              <div className="grabar-centro">
                <div className="grabar-titulo">❌ Error</div>
                <div className="login-error" style={{ marginBottom: 16 }}>{error}</div>
                <div style={{ display: 'flex', gap: 10 }}>
                  <button className="btn-secundario" onClick={limpiar}>Reintentar</button>
                  <button className="btn-secundario" onClick={() => setAbierto(false)}>Cerrar</button>
                </div>
              </div>
            )}

          </div>
        </div>
      )}
    </>
  )
}