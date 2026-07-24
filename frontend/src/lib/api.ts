// frontend/src/lib/api.ts
export const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000'

function getToken() {
  return localStorage.getItem('sigav_token')
}

// Decodifica el payload del JWT sin verificar la firma (solo lectura en el cliente,
// la verificación real siempre la hace el backend en cada request).
export function getUsuarioActual(): { usuarioId: string; organizacionId: string; rol: string; nombre: string } | null {
  const token = getToken()
  if (!token) return null
  try {
    const payload = token.split('.')[1]
    const json = JSON.parse(decodeURIComponent(escape(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))))
    return json
  } catch {
    return null
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken()

  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  })

  if (res.status === 401) {
    localStorage.removeItem('sigav_token')
    window.location.href = '/login'
    throw new Error('Sesión expirada')
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Error desconocido' }))
    throw new Error(err.error ?? `HTTP ${res.status}`)
  }

  return res.json()
}

// ── Descarga de archivos binarios (PDF, etc.) ─────────────────────
async function descargarArchivo(path: string, nombreSugerido: string): Promise<void> {
  const token = getToken()

  const res = await fetch(`${BASE_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Error desconocido' }))
    throw new Error(err.error ?? `HTTP ${res.status}`)
  }

  const blob = await res.blob()
  const url  = window.URL.createObjectURL(blob)

  const a = document.createElement('a')
  a.href = url
  a.download = nombreSugerido
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.URL.revokeObjectURL(url)
}

// ── Auth ──────────────────────────────────────────────────────────
export const api = {
  auth: {
    login: (telefono: string, pin: string) =>
      request<{ token: string; usuario: any }>('/api/auth/login', {
        method: 'POST',
        body:   JSON.stringify({ telefono, pin }),
      }),
    me: () => request<any>('/api/auth/me'),
    existeTelefono: (telefono: string) =>
  request<{ existe: boolean; activo?: boolean; nombre?: string; mensaje?: string }>(`/api/auth/existe/${telefono}`),
registro: (datos: { telefono: string; nombre: string; pin: string }) =>
  request<{ token: string; usuario: any }>('/api/auth/registro', {
    method: 'POST',
    body: JSON.stringify(datos),
  }),
  solicitarReseteo: (telefono: string) =>
      request<{ ok: boolean; mensaje: string }>('/api/auth/solicitar-reseteo', {
        method: 'POST',
        body: JSON.stringify({ telefono }),
      }),
  },

  // ── Dashboard ─────────────────────────────────────────────────
  dashboard: {
    get: () => request<DashboardData>('/api/costos/dashboard'),
  },

  // ── Reportes ────────────────────────────────────────────────────
  reportes: {
    descargarPdf: () => {
      const fecha = new Date().toISOString().split('T')[0]
      return descargarArchivo('/api/reportes/pdf', `SIGAV_reporte_${fecha}.pdf`)
    },
    descargarExcel: () => {
      const fecha = new Date().toISOString().split('T')[0]
      return descargarArchivo('/api/reportes/excel', `SIGAV_reporte_${fecha}.xlsx`)
    },
  },

  // ── Stock ─────────────────────────────────────────────────────
  stock: {
    listar:    () => request<StockItem[]>('/api/stock'),
    alertas:   () => request<AlertaStock[]>('/api/stock/alertas'),
    movimientos: (params?: FiltrosMovimientos) => {
      const limpio: Record<string, string> = {}
      if (params) {
        Object.entries(params).forEach(([k, v]) => {
          if (v !== undefined && v !== '' && v !== null) limpio[k] = String(v)
        })
      }
      const qs = new URLSearchParams(limpio).toString()
      return request<RespuestaMovimientos>(`/api/stock/movimientos${qs ? `?${qs}` : ''}`)
    },
    filtrosDisponibles: () => request<FiltrosDisponibles>('/api/stock/movimientos/filtros'),
    editarMovimiento: (id: string, datos: { cantidad?: number; observaciones?: string | null; fechaLabor?: string | null }) =>
      request<MovimientoDetalle>(`/api/stock/movimientos/${id}`, { method: 'PATCH', body: JSON.stringify(datos) }),
    eliminarMovimiento: (id: string) =>
      request<{ ok: boolean; mensaje: string }>(`/api/stock/movimientos/${id}`, { method: 'DELETE' }),
    registrarEgreso: (datos: { insumoId: string; depositoId: string; loteId?: string; cantidad: number; observaciones?: string }) =>
      request<{ ok: boolean; mensaje: string }>('/api/stock/egreso', { method: 'POST', body: JSON.stringify(datos) }),
    registrarIngreso: (datos: { insumoId: string; depositoId: string; cantidad: number; precioUsd?: number }) =>
      request<{ ok: boolean; mensaje: string }>('/api/stock/ingreso', { method: 'POST', body: JSON.stringify(datos) }),
  },

  // ── Usuarios (solo ADMIN) ─────────────────────────────────────
  usuarios: {
    listar: () => request<UsuarioGestion[]>('/api/usuarios'),
    crear: (datos: CrearUsuarioInput) =>
      request<UsuarioGestion>('/api/usuarios', { method: 'POST', body: JSON.stringify(datos) }),
    editar: (id: string, datos: Partial<CrearUsuarioInput & { activo: boolean }>) =>
      request<UsuarioGestion>(`/api/usuarios/${id}`, { method: 'PATCH', body: JSON.stringify(datos) }),
     resetearPin: (id: string) =>
  request<{ ok: boolean; mensaje: string }>(`/api/usuarios/${id}/resetear-pin`, {
    method: 'PATCH',
    body: JSON.stringify({}),
  }),
    desactivar: (id: string) =>
      request<{ ok: boolean; mensaje: string }>(`/api/usuarios/${id}`, { method: 'DELETE' }),
  },

  // ── Lotes ─────────────────────────────────────────────────────
  lotes: {
    listar: () => request<LoteResumen[]>('/api/lotes'),
    detalle: (id: string) => request<any>(`/api/lotes/${id}`),
  },
// ── Resumen stocks ─────────────────────────────────────────────────────
  resumenStocks: {
    get: () => request<ResumenStocks>('/api/resumen-stocks'),
  },

  // ── Costos ────────────────────────────────────────────────────
  costos: {
    resumen:   () => request<any>('/api/costos/resumen'),
    porLote:   () => request<CostoLote[]>('/api/costos/lotes'),
    evolucion: (semanas = 12) => request<any>(`/api/costos/evolucion?semanas=${semanas}`),
  },

// ── Combustible ────────────────────────────────────────────────────
  combustible: {
    tanques: () => request<TanqueCombustible[]>('/api/combustible/tanques'),
    editarCapacidad: (id: string, capacidadLitros: number) =>
      request<{ id: string; nombre: string; capacidadLitros: number }>(`/api/combustible/tanques/${id}/capacidad`, {
        method: 'PATCH',
        body: JSON.stringify({ capacidadLitros }),
      }),
  },

  // ── Granos ──────────────────────────────────────────────────
  granos: {
    stock: (filtros?: { cultivo?: string; depositoId?: string }) => {
      const params = new URLSearchParams()
      if (filtros?.cultivo)    params.set('cultivo', filtros.cultivo)
      if (filtros?.depositoId) params.set('depositoId', filtros.depositoId)
      const qs = params.toString()
      return request<StockGranoItem[]>(`/api/granos/stock${qs ? `?${qs}` : ''}`)
    },
    movimientos: (filtros?: { cultivo?: string; depositoId?: string }) => {
      const params = new URLSearchParams()
      if (filtros?.cultivo)    params.set('cultivo', filtros.cultivo)
      if (filtros?.depositoId) params.set('depositoId', filtros.depositoId)
      const qs = params.toString()
      return request<MovimientoGranoItem[]>(`/api/granos/movimientos${qs ? `?${qs}` : ''}`)
    },
    registrarMovimiento: (datos: {
      cultivo: string
      depositoId: string
      tipo: 'INGRESO_COSECHA' | 'SALIDA_VENTA' | 'SALIDA_CONSUMO'
      toneladas: number
      humedad?: number
      documento?: string
      observaciones?: string
    }) => request<{ ok: boolean; mensaje: string }>('/api/granos/movimiento', {
      method: 'POST',
      body: JSON.stringify(datos),
    }),
    editarPrecioReferencia: (cultivo: string, depositoId: string, datos: {
      precioReferUsd?: number | null
      precioReferArs?: number | null
    }) => request<StockGranoItem>(`/api/granos/stock/${cultivo}/${depositoId}`, {
      method: 'PATCH',
      body: JSON.stringify(datos),
    }),
  },
    // ── Hacienda ──────────────────────────────────────────────────
  hacienda: {
    stock: () => request<StockHaciendaItem[]>('/api/hacienda/stock'),
    movimientos: (categoria?: string) => {
      const qs = categoria ? `?categoria=${categoria}` : ''
      return request<MovimientoHaciendaItem[]>(`/api/hacienda/movimientos${qs}`)
    },
    registrarMovimiento: (datos: {
      categoria: string
      tipo: 'NACIMIENTO' | 'COMPRA' | 'VENTA' | 'CONSUMO' | 'MUERTE'
      cantidad: number
      pesoPromedioKg?: number
      documento?: string
      observaciones?: string
    }) => request<{ ok: boolean; mensaje: string }>('/api/hacienda/movimiento', {
      method: 'POST',
      body: JSON.stringify(datos),
    }),
    editarReferencia: (categoria: string, datos: {
      pesoPromedioKg?: number | null
      precioReferUsdKg?: number | null
    }) => request<StockHaciendaItem>(`/api/hacienda/stock/${categoria}`, {
      method: 'PATCH',
      body: JSON.stringify(datos),
    }),
  },
   // ── Campañas ──────────────────────────────────────────────────
  campanas: {
    listar: (estado?: 'activa' | 'finalizada') => {
      const qs = estado ? `?estado=${estado}` : ''
      return request<CampanaItem[]>(`/api/campanas${qs}`)
    },
    detalle: (id: string) => request<CampanaDetalle>(`/api/campanas/${id}`),
    editar: (id: string, datos: {
      nombre?:      string
      cultivo?:     TipoCultivo
      presupuesto?: number | null
      fechaFin?:    string | null
    }) => request<CampanaItem>(`/api/campanas/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(datos),
    }),
  },
}


// ── Tipos ─────────────────────────────────────────────────────────
export interface DashboardData {
  alertasStock:        { insumo: string; cantidad: number; unidad: string }[]
  campanas:            { lote: string; campana: string; costoHa: number; presupuesto: number | null; alerta: boolean }[]
  movimientosRecientes: any[]
  audiosRecientes:     { id: string; estadoProceso: string; transcripcion: string | null; creadoEn: string }[]
}

export interface StockItem {
  insumoId:  string
  nombre:    string
  categoria: string
  unidad:    string
  total:     number
  depositos: { nombre: string; tipo: string; cantidad: number }[]
}

export interface AlertaStock {
  insumo:    string
  cantidad:  number
  unidad:    string
  deposito:  string
  severidad: 'critico' | 'bajo'
}

// ── Filtros de movimientos ─────────────────────────────────────────
export interface FiltrosMovimientos {
  page?:     number
  limit?:    number
  tipo?:     'INGRESO' | 'EGRESO' | 'AJUSTE' | 'DEVOLUCION' | ''
  insumoId?: string
  loteId?:   string
  desde?:    string  // YYYY-MM-DD
  hasta?:    string  // YYYY-MM-DD
  busqueda?: string
}

export interface MovimientoDetalle {
  id:                string
  tipo:               string
  cantidad:           number
  fechaRegistro:      string
  fechaLabor:         string | null
  observaciones:      string | null
  precioUnitarioUsd:  number | null
  insumo:   { nombre: string; unidad: string; categoria: string }
  deposito: { nombre: string }
  lote:     { nombre: string } | null
  usuario:  { nombre: string }
}

export interface RespuestaMovimientos {
  data:  MovimientoDetalle[]
  total: number
  page:  number
  pages: number
}

export interface FiltrosDisponibles {
  insumos:   { id: string; nombre: string; unidad?: string }[]
  lotes:     { id: string; nombre: string }[]
  depositos: { id: string; nombre: string }[]
}

// ── Usuarios ────────────────────────────────────────────────────────
export type RolUsuario = 'ADMIN' | 'AGRONOMO' | 'OPERARIO' | 'CONTABLE'

export interface UsuarioGestion {
  id:             string
  nombre:         string
  telefono:       string
  email:          string | null
  rol:            RolUsuario
  activo:         boolean
  creadoEn:       string
  audiosEnviados: number
  movimientos:    number
}

export interface CrearUsuarioInput {
  nombre:   string
  telefono: string
  email?:   string
  rol:      RolUsuario
}

export interface LoteResumen {
  id:               string
  nombre:           string
  hectareas:        number
  campo:            string
  campanaActiva:    { nombre: string; cultivo: string; presupuesto: number } | null
  totalMovimientos: number
}

export interface CostoLote {
  lote:                  string
  hectareas:             number
  campana:               string
  costoTotalUsd:         number
  costoUsdHa:            number
  presupuestoHa:         number | null
  desvioUsdHa:           number | null
  alerta:                boolean
  puntoEquilibrioQqHa:   number
}

export type TipoCultivo =
  | 'SOJA' | 'MAIZ' | 'TRIGO' | 'GIRASOL' | 'SORGO'
  | 'ALFALFA' | 'BOVINOS_CARNE' | 'BOVINOS_LECHE' | 'PORCINOS' | 'OTRO'
 
export interface CampanaItem {
  id:          string
  nombre:      string
  cultivo:     TipoCultivo
  fechaInicio: string
  fechaFin:    string | null
  presupuesto: number | null
  lote:        { id: string; nombre: string; hectareas: number }
  _count:      { costos: number }
}
 
export interface CampanaDetalle extends Omit<CampanaItem, '_count'> {
  lote:   { id: string; nombre: string; hectareas: number; campoId: string }
  costos: {
    id: string
    categoriaGasto: string
    descripcion: string
    montoUsd: number
    montoArs: number
    fechaRegistro: string
  }[]
}
// ── Agregar en el tipo UsuarioGestion, un campo mas ─────────────────
 
export interface UsuarioGestion {
  id:             string
  nombre:         string
  telefono:       string
  email:          string | null
  rol:            RolUsuario
  activo:         boolean
  creadoEn:       string
  audiosEnviados: number
  movimientos:    number
  pinResetSolicitado: string | null   // <-- NUEVO: fecha ISO si hay solicitud pendiente, null si no
}

export interface StockGranoItem {
  cultivo:        string
  deposito:       string
  depositoId:     string
  tipoDeposito:   string
  toneladas:      number
  precioReferUsd: number | null
  precioReferArs: number | null
  valorTotalUsd:  number | null
  valorTotalArs:  number | null
}

export interface MovimientoGranoItem {
  id:            string
  cultivo:       string
  deposito:      string
  tipo:          'INGRESO_COSECHA' | 'SALIDA_VENTA' | 'SALIDA_CONSUMO'
  toneladas:     number
  humedad:       number | null
  documento:     string | null
  observaciones: string | null
  usuario:       string
  fechaRegistro: string
  fechaLabor:    string | null
}
export interface StockHaciendaItem {
  categoria:        string
  cantidad:         number
  pesoPromedioKg:   number | null
  precioReferUsdKg: number | null
  kgTotales:        number | null
  valorTotalUsd:    number | null
}
 
export interface MovimientoHaciendaItem {
  id:             string
  categoria:      string
  tipo:           'NACIMIENTO' | 'COMPRA' | 'VENTA' | 'CONSUMO' | 'MUERTE'
  cantidad:       number
  pesoPromedioKg: number | null
  documento:      string | null
  observaciones:  string | null
  usuario:        string
  fechaRegistro:  string
  fechaLabor:     string | null
}

export interface TanqueCombustible {
  id:                  string
  nombre:              string
  capacidadLitros:     number | null
  litrosActuales:      number
  porcentajeOcupacion: number | null
  insumos:             { nombre: string; cantidad: number; unidad: string }[]
  alertaBajo:          boolean
}
export interface ResumenStocks {
  valorTotalGeneralUsd: number
  totalAlertas: number
  insumos: {
    itemsConStock: number
    valorTotalUsd: number
    alertas: { nombre: string; cantidad: number; unidad: string }[]
  }
  granos: {
    toneladasTotales: number
    valorTotalUsd: number
  }
  hacienda: {
    cabezasTotales: number
    valorTotalUsd: number
  }
  combustible: {
    litrosTotales: number
    valorTotalUsd: number
    tanquesBajos: number
  }
}