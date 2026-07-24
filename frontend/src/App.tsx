// frontend/src/App.tsx
import { useState } from 'react'
import { useDashboard } from './hooks/useDashboard'
import { api, getUsuarioActual } from './lib/api'
import { puedeVerCampanas, puedeVerCostos, puedeGrabarPorVoz, puedeExportarReportes, puedeGestionarUsuarios } from './lib/permisos'
import Login from './components/Login'
import HistorialMovimientos from './components/HistorialMovimientos'
import GestionUsuarios from './components/GestionUsuarios'
import Ayuda from './components/Ayuda'
import { GraficoEstructuraCostos, GraficoEvolucionCostos, GraficoCostoPorLote } from './components/Graficos'
import './index.css'
import GrabadorAudio from './components/GrabadorAudio'
import CampanasScreen from './components/CampanasScreen'
import StockGranosScreen from './components/StockGranosScreen'
import StockHaciendaScreen from './components/StockHaciendaScreen'
import StockCombustibleScreen from './components/StockCombustibleScreen'
import ResumenStocksScreen from './components/ResumenStocksScreen'

const Icon = {
  home:    () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>,
  stock:   () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>,
  lotes:   () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/></svg>,
  campanas: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>,
  granos:  () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 2v20M8 6l4-4 4 4M8 12l4 4 4-4M6 18h12"/></svg>,
  costos:  () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/></svg>,
  audio:   () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/><path d="M19 10v2a7 7 0 01-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>,
  alerta:  () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>,
  refresh: () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 11-2.12-9.36L23 10"/></svg>,
  pdf:     () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="12" y1="18" x2="12" y2="12"/><line x1="9" y1="15" x2="15" y2="15"/></svg>,
  excel:   () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="19"/><line x1="16" y1="13" x2="8" y2="19"/></svg>,
  historial: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 3v5h5"/><path d="M3.05 13A9 9 0 106 5.3L3 8"/><path d="M12 7v5l4 2"/></svg>,
  usuarios: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/></svg>,
  ayuda:   () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 015.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>,
  hacienda: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
  <path d="M4 10c0-2 2-4 4-4h8c2 0 4 2 4 4v6a2 2 0 01-2 2H6a2 2 0 01-2-2z"/>
  <circle cx="8" cy="9" r="1"/><circle cx="16" cy="9" r="1"/>
</svg>,
combustible: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
  <path d="M3 22h12M6 22V4a1 1 0 011-1h4a1 1 0 011 1v18M13 8h3l2 3v7a1 1 0 01-1 1h-1"/>
  <circle cx="16" cy="14" r="1"/>
</svg>,
resumen: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
  <rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/>
  <rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>
</svg>,
}

type Pagina = 'dashboard' | 'resumen' | 'stock' | 'granos' | 'hacienda' | 'combustible' | 'movimientos' | 'lotes' | 'campanas' | 'costos' | 'audios' | 'usuarios' | 'ayuda'

export default function App() {
  const [pagina, setPagina] = useState<Pagina>('dashboard')
  const [autenticado, setAutenticado] = useState<boolean>(
    () => !!localStorage.getItem('sigav_token')
  )

  function handleLogout() {
    localStorage.removeItem('sigav_token')
    setAutenticado(false)
  }

  if (!autenticado) {
    return <Login onLoginExitoso={() => setAutenticado(true)} />
  }

  return <Dashboard pagina={pagina} setPagina={setPagina} onLogout={handleLogout} />
}

function Dashboard({
  pagina,
  setPagina,
  onLogout,
}: {
  pagina: Pagina
  setPagina: (p: Pagina) => void
  onLogout: () => void
}) {
  const { dashboard, stock, costos, cargando, error, recargar, ultimaActualizacion } = useDashboard()
  const [exportando, setExportando]   = useState<'pdf' | 'excel' | null>(null)
  const [menuAbierto, setMenuAbierto] = useState(false)
  const rol = getUsuarioActual()?.rol as any
  const esAdmin = puedeGestionarUsuarios(rol)

  async function handleExportar(formato: 'pdf' | 'excel') {
    setMenuAbierto(false)
    setExportando(formato)
    try {
      if (formato === 'pdf') await api.reportes.descargarPdf()
      else                   await api.reportes.descargarExcel()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'No se pudo generar el reporte')
    } finally {
      setExportando(null)
    }
  }

  // Items de nav, filtrados según lo que cada rol puede ver.
  // OPERARIO: no ve Campañas ni Costos (info financiera).
  // El resto de las pantallas (Stock, Granos, Movimientos, Audios, Ayuda)
  // son operativas y las ve todo el mundo.
  const navItems = [
  { id: 'dashboard',    label: 'Inicio',        Icon: Icon.home,        visible: true },
  { id: 'lotes',        label: 'Lotes',         Icon: Icon.lotes,       visible: true },
  { id: 'campanas',     label: 'Campañas',      Icon: Icon.campanas,    visible: puedeVerCampanas(rol) },
  { id: 'resumen',      label: 'Resumen Stocks',Icon: Icon.resumen,     visible: true },
  { id: 'stock',        label: 'Stock',         Icon: Icon.stock,       visible: true },
  { id: 'granos',       label: 'Granos',        Icon: Icon.granos,      visible: true },
  { id: 'hacienda',     label: 'Hacienda',      Icon: Icon.hacienda,    visible: true },
  { id: 'combustible',  label: 'Combustible',   Icon: Icon.combustible, visible: true },
  { id: 'movimientos',  label: 'Movimientos',   Icon: Icon.historial,   visible: true },
  { id: 'costos',       label: 'Costos',        Icon: Icon.costos,     visible: puedeVerCostos(rol) },
  { id: 'audios',       label: 'Audios IA',     Icon: Icon.audio,      visible: true },
  { id: 'ayuda',        label: 'Ayuda',         Icon: Icon.ayuda,      visible: true },
  { id: 'usuarios',     label: 'Usuarios',      Icon: Icon.usuarios,   visible: esAdmin },
].filter(item => item.visible)

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="sidebar-logo">
          <h1>Agro Voice</h1>
          <span>Gestión agropecuaria</span>
        </div>

        <nav className="sidebar-nav">
          {navItems.map(({ id, label, Icon: Ic }) => (
            <div
              key={id}
              className={`nav-item ${pagina === id ? 'activo' : ''}`}
              onClick={() => setPagina(id as Pagina)}
            >
              <Ic /> {label}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          v0.1 MVP · Córdoba AR
          <button
            onClick={onLogout}
            style={{
              display: 'block', marginTop: 8, background: 'none', border: 'none',
              color: 'rgba(255,255,255,.5)', cursor: 'pointer', fontSize: 12,
              fontFamily: 'var(--font-data)', padding: 0, textDecoration: 'underline',
            }}
          >
            Cerrar sesión
          </button>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <span className="topbar-title">
            {{
              dashboard: 'Panel de control',
              lotes: 'Lotes',
              campanas: 'Campañas',
              stock: 'Inventario',
              granos: 'Stock de Granos',
              movimientos: 'Historial de movimientos',
              costos: 'Costos',
              audios: 'Audios procesados',
              usuarios: 'Gestión de usuarios',
              ayuda: 'Ayuda y ejemplos',
  hacienda: 'Composición del Rodeo',
  combustible: 'Tanques de Combustible',
  resumen: 'Resumen General de Stocks',
            }[pagina]}
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {ultimaActualizacion && (
              <span className="topbar-fecha">
                Actualizado {ultimaActualizacion.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}
              </span>
            )}
            {puedeExportarReportes(rol) && (
              <div style={{ position: 'relative' }}>
                <button
                  onClick={() => setMenuAbierto(v => !v)}
                  disabled={exportando !== null}
                  style={{
                    background: 'var(--pasto)', border: 'none', borderRadius: 5, cursor: exportando ? 'default' : 'pointer',
                    color: 'white', display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px',
                    fontSize: 12, fontWeight: 500, opacity: exportando ? 0.7 : 1,
                  }}
                >
                  <Icon.pdf /> <span className="btn-exportar-texto">{exportando ? `Generando ${exportando.toUpperCase()}...` : 'Exportar'}</span>
                </button>
                {menuAbierto && (
                  <>
                    <div onClick={() => setMenuAbierto(false)} style={{ position: 'fixed', inset: 0, zIndex: 60 }} />
                    <div style={{
                      position: 'absolute', top: '110%', right: 0, zIndex: 61,
                      background: 'var(--blanco)', border: '1px solid var(--borde)', borderRadius: 6,
                      boxShadow: 'var(--sombra)', minWidth: 160, maxWidth: '90vw', overflow: 'hidden',
                    }}>
                      <div onClick={() => handleExportar('pdf')} style={{ padding: '10px 14px', fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }} onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--cielo)')} onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}>
                        <Icon.pdf /> Reporte en PDF
                      </div>
                      <div onClick={() => handleExportar('excel')} style={{ padding: '10px 14px', fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, borderTop: '1px solid var(--borde)' }} onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--cielo)')} onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}>
                        <Icon.excel /> Reporte en Excel
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}
            <button onClick={recargar} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--polvo)', display: 'flex', alignItems: 'center', gap: 4 }}>
              <Icon.refresh /> <span className="btn-exportar-texto" style={{ fontSize: 12 }}>Actualizar</span>
            </button>
            <button
              onClick={onLogout}
              title="Cerrar sesión"
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--polvo)', display: 'flex', alignItems: 'center', gap: 4, padding: '4px 6px' }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4"/>
                <polyline points="16 17 21 12 16 7"/>
                <line x1="21" y1="12" x2="9" y2="12"/>
              </svg>
              <span className="btn-exportar-texto" style={{ fontSize: 12 }}>Salir</span>
            </button>
          </div>
        </header>

        <div className="contenido">
          {cargando && !dashboard && <div className="loading">Cargando datos...</div>}
          {error    && <div className="loading" style={{ color: 'var(--alerta)' }}>Error: {error}</div>}

          {pagina === 'ayuda' && <Ayuda />}
          {pagina === 'granos' && <StockGranosScreen />}
          {pagina === 'hacienda' && <StockHaciendaScreen />}
          {pagina === 'combustible' && <StockCombustibleScreen />}
          {pagina === 'resumen' && <ResumenStocksScreen />}
          

          {!cargando && dashboard && (
            <>
              {pagina === 'dashboard'   && <VistaDashboard dashboard={dashboard} costos={costos} />}
              {pagina === 'stock'       && <VistaStock stock={stock} />}
              {pagina === 'movimientos' && <HistorialMovimientos />}
              {pagina === 'lotes'       && <VistaLotes costos={costos} />}
              {pagina === 'campanas'    && puedeVerCampanas(rol) && <CampanasScreen onCambio={recargar} />}
              {pagina === 'costos'      && puedeVerCostos(rol) && <VistaCostos costos={costos} />}
              {pagina === 'audios'      && <VistaAudios audios={dashboard.audiosRecientes} />}
              {pagina === 'usuarios'    && esAdmin && <GestionUsuarios />}
            </>
          )}
        </div>
        {puedeGrabarPorVoz(rol) && <GrabadorAudio onRegistrado={recargar} />}
      </main>
    </div>
  )
}

function VistaDashboard({ dashboard, costos }: { dashboard: any; costos: any[] }) {
  const totalHectareas = costos.reduce((s, c) => s + c.hectareas, 0)
  const totalCostoUsd  = costos.reduce((s, c) => s + c.costoTotalUsd, 0)
  const lotesAlerta    = costos.filter(c => c.alerta).length
  const audiosHoy      = dashboard.audiosRecientes.filter((a: any) =>
    new Date(a.creadoEn).toDateString() === new Date().toDateString()
  ).length

  return (
    <>
      <div className="grid-kpi">
        <div className="card">
          <div className="kpi-icono kpi-verde"><Icon.lotes /></div>
          <div className="kpi-valor">{totalHectareas.toLocaleString('es-AR')}</div>
          <div className="kpi-unidad">hectáreas en campaña</div>
        </div>
        <div className="card">
          <div className="kpi-icono kpi-trigo"><Icon.costos /></div>
          <div className="kpi-valor">USD {Math.round(totalCostoUsd / (totalHectareas || 1))}</div>
          <div className="kpi-unidad">costo promedio / ha</div>
        </div>
        <div className="card">
          <div className="kpi-icono" style={{ background: lotesAlerta > 0 ? 'var(--alerta-bg)' : '#E8F5E9', color: lotesAlerta > 0 ? 'var(--alerta)' : 'var(--pasto)' }}>
            <Icon.alerta />
          </div>
          <div className="kpi-valor" style={{ color: lotesAlerta > 0 ? 'var(--alerta)' : undefined }}>{lotesAlerta}</div>
          <div className="kpi-unidad">lotes sobre presupuesto</div>
        </div>
        <div className="card">
          <div className="kpi-icono kpi-tierra"><Icon.audio /></div>
          <div className="kpi-valor">{audiosHoy}</div>
          <div className="kpi-unidad">audios procesados hoy</div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-titulo">Evolución de costos acumulados (12 semanas)</div>
        <GraficoEvolucionCostos semanas={12} />
      </div>

      <div className="grid-3">
        <div className="card">
          <div className="card-titulo">Alertas de stock</div>
          {dashboard.alertasStock.length === 0 ? (
            <div className="vacio">✓ Stock en niveles normales</div>
          ) : (
            dashboard.alertasStock.map((a: any, i: number) => (
              <div className="alerta-item" key={i}>
                <span>{a.insumo}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontFamily: 'var(--font-data)', fontSize: 13 }}>{a.cantidad} {a.unidad.toLowerCase()}</span>
                  <span className={`badge badge-${a.severidad === 'critico' ? 'critico' : 'bajo'}`}>{a.severidad}</span>
                </div>
              </div>
            ))
          )}
        </div>
        <div className="card">
          <div className="card-titulo">Actividad reciente</div>
          {dashboard.audiosRecientes.length === 0 ? (
            <div className="vacio">Sin actividad registrada</div>
          ) : (
            dashboard.audiosRecientes.map((a: any) => (
              <div className="actividad-item" key={a.id}>
                <div className={`actividad-dot ${a.estadoProceso === 'ERROR' ? 'error' : a.estadoProceso === 'PENDIENTE' ? 'pendiente' : ''}`} />
                <div>
                  <div className="actividad-texto">
                    {a.transcripcion ? a.transcripcion.substring(0, 80) + (a.transcripcion.length > 80 ? '...' : '') : <em style={{ color: 'var(--polvo)' }}>Sin transcripción</em>}
                  </div>
                  <div className="actividad-hora">
                    {new Date(a.creadoEn).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                    {' · '}
                    <span className={`estado estado-${a.estadoProceso}`}>{a.estadoProceso.toLowerCase()}</span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </>
  )
}

function VistaStock({ stock }: { stock: any[] }) {
  const categorias = [...new Set(stock.map(s => s.categoria))]
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {categorias.map(cat => (
        <div className="card" key={cat}>
          <div className="card-titulo">{cat.replace(/_/g, ' ')}</div>
          <table className="tabla tabla-responsive">
            <thead><tr><th>Insumo</th><th>Total</th><th>Unidad</th><th>Depósito</th></tr></thead>
            <tbody>
              {stock.filter(s => s.categoria === cat).map(s => (
                <tr key={s.insumoId}>
                  <td data-label="Insumo">{s.nombre}</td>
                  <td data-label="Total"><span className="num">{s.total.toLocaleString('es-AR')}</span></td>
                  <td data-label="Unidad" style={{ color: 'var(--polvo)', fontSize: 13 }}>{s.unidad.toLowerCase()}</td>
                  <td data-label="Depósito" style={{ fontSize: 13 }}>{s.depositos.map((d: any) => d.nombre).join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  )
}

function VistaLotes({ costos }: { costos: any[] }) {
  return (
    <div className="card">
      <div className="card-titulo">Lotes en campaña activa</div>
      <table className="tabla tabla-responsive">
        <thead><tr><th>Lote</th><th>Campaña</th><th>Hectáreas</th><th>Costo / ha</th><th>Presupuesto</th><th>Desvío</th><th>Punto eq. (qq/ha)</th></tr></thead>
        <tbody>
          {costos.length === 0 ? (
            <tr><td colSpan={7} className="vacio">Sin campañas activas</td></tr>
          ) : (
            costos.map((c, i) => (
              <tr key={i}>
                <td data-label="Lote" style={{ fontWeight: 500 }}>{c.lote}</td>
                <td data-label="Campaña" style={{ fontSize: 13, color: 'var(--polvo)' }}>{c.campana}</td>
                <td data-label="Hectáreas"><span className="num">{c.hectareas}</span></td>
                <td data-label="Costo/ha"><span className="num">USD {c.costoUsdHa}</span></td>
                <td data-label="Presupuesto"><span className="num" style={{ color: 'var(--polvo)' }}>{c.presupuestoHa ? `USD ${c.presupuestoHa}` : '—'}</span></td>
                <td data-label="Desvío">{c.desvioUsdHa !== null ? <span className={`num ${c.desvioUsdHa > 0 ? 'desvio-pos' : 'desvio-neg'}`}>{c.desvioUsdHa > 0 ? '+' : ''}{c.desvioUsdHa}</span> : '—'}</td>
                <td data-label="Punto eq. (qq/ha)"><span className="num">{c.puntoEquilibrioQqHa}</span></td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}

function VistaCostos({ costos }: { costos: any[] }) {
  const totalUsd    = costos.reduce((s, c) => s + c.costoTotalUsd, 0)
  const lotesAlerta = costos.filter(c => c.alerta)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {lotesAlerta.length > 0 && (
        <div className="card" style={{ borderLeft: '3px solid var(--alerta)', background: 'var(--alerta-bg)' }}>
          <div className="card-titulo" style={{ color: 'var(--alerta)' }}><Icon.alerta /> Lotes sobre presupuesto</div>
          {lotesAlerta.map((c, i) => (
            <div className="alerta-item" key={i}>
              <span style={{ fontWeight: 500 }}>{c.lote}</span>
              <span style={{ color: 'var(--alerta)', fontFamily: 'var(--font-data)', fontSize: 13 }}>+USD {c.desvioUsdHa}/ha sobre presupuesto</span>
            </div>
          ))}
        </div>
      )}
      <div className="grid-2">
        <div className="card">
          <div className="card-titulo">Inversión total acumulada</div>
          <div className="kpi-valor" style={{ fontSize: 40 }}>USD {Math.round(totalUsd).toLocaleString('es-AR')}</div>
          <div className="kpi-unidad">en todas las campañas activas</div>
        </div>
        <div className="card">
          <div className="card-titulo">Estructura de costos</div>
          <GraficoEstructuraCostos />
        </div>
      </div>
      <div className="card">
        <div className="card-titulo">Costo real vs presupuesto por lote (USD/ha)</div>
        <GraficoCostoPorLote costos={costos} />
      </div>
      <VistaLotes costos={costos} />
    </div>
  )
}

function VistaAudios({ audios }: { audios: any[] }) {
  return (
    <div className="card">
      <div className="card-titulo">Últimos audios procesados por IA</div>
      {audios.length === 0 ? (
        <div className="vacio">No hay audios registrados aún. Usá el micrófono verde para grabar.</div>
      ) : (
        audios.map((a) => (
          <div className="actividad-item" key={a.id}>
            <div className={`actividad-dot ${a.estadoProceso === 'ERROR' ? 'error' : a.estadoProceso !== 'COMPLETADO' ? 'pendiente' : ''}`} />
            <div style={{ flex: 1 }}>
              <div className="actividad-texto">{a.transcripcion ?? <em style={{ color: 'var(--polvo)' }}>Sin transcripción disponible</em>}</div>
              <div className="actividad-hora" style={{ display: 'flex', gap: 12, marginTop: 4 }}>
                <span>{new Date(a.creadoEn).toLocaleString('es-AR')}</span>
                <span className={`estado estado-${a.estadoProceso}`}>{a.estadoProceso.toLowerCase()}</span>
                {a.procesadoEn && <span>procesado en {Math.round((new Date(a.procesadoEn).getTime() - new Date(a.creadoEn).getTime()) / 1000)}s</span>}
              </div>
            </div>
          </div>
        ))
      )}
    </div>
  )
}
