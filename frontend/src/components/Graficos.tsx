// frontend/src/components/Graficos.tsx
import { useEffect, useState } from 'react'
import {
  PieChart, Pie, Cell,
  AreaChart, Area,
  BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from 'recharts'
import { api } from '../lib/api'

// ── Paleta consistente con el design system del dashboard ─────────
const COLORES = ['#2D5A27', '#C8A84B', '#4A8C42', '#993C1D', '#8A7A6A', '#3B2A1A', '#B8860B']

const ETIQUETAS_CATEGORIA: Record<string, string> = {
  SEMILLA:             'Semillas',
  FERTILIZACION:       'Fertilización',
  PROTECCION_CULTIVO:  'Protección de cultivo',
  COMBUSTIBLE:         'Combustible',
  LABOR_PROPIA:        'Labor propia',
  LABOR_CONTRATISTA:   'Contratistas',
  FLETE:               'Fletes',
  ANALISIS_SUELO:      'Análisis de suelo',
  GASTO_ESTRUCTURA:    'Gastos de estructura',
  OTRO:                'Otros',
}

// ── Tooltip custom con la tipografía del sistema ──────────────────
function TooltipCustom({ active, payload, label, prefijo = 'USD ' }: any) {
  if (!active || !payload?.length) return null
  return (
    <div style={{
      background: 'var(--blanco)', border: '1px solid var(--borde)',
      borderRadius: 6, padding: '8px 12px', fontSize: 12,
      boxShadow: 'var(--sombra)', fontFamily: 'var(--font-data)',
    }}>
      {label && <div style={{ color: 'var(--polvo)', marginBottom: 4 }}>{label}</div>}
      {payload.map((p: any, i: number) => (
        <div key={i} style={{ color: p.color ?? p.fill, fontWeight: 500 }}>
          {p.name}: {prefijo}{Number(p.value).toLocaleString('es-AR')}
        </div>
      ))}
    </div>
  )
}

// ── 1. Estructura de costos (torta) ───────────────────────────────
export function GraficoEstructuraCostos() {
  const [data, setData]       = useState<any[]>([])
  const [cargando, setCarg]   = useState(true)

  useEffect(() => {
    api.costos.resumen()
      .then((r) => setData(
        r.porCategoria.map((c: any) => ({
          nombre: ETIQUETAS_CATEGORIA[c.categoria] ?? c.categoria,
          valor:  c.montoUsd,
          porcentaje: c.porcentaje,
        }))
      ))
      .finally(() => setCarg(false))
  }, [])

  if (cargando) return <div className="loading">Cargando estructura de costos...</div>
  if (!data.length) return <div className="vacio">Sin costos registrados todavía</div>

  return (
    <ResponsiveContainer width="100%" height={260}>
      <PieChart>
        <Pie
          data={data}
          dataKey="valor"
          nameKey="nombre"
          cx="50%"
          cy="50%"
          innerRadius={55}
          outerRadius={90}
          paddingAngle={2}
        >
          {data.map((_, i) => <Cell key={i} fill={COLORES[i % COLORES.length]} />)}
        </Pie>
        <Tooltip content={<TooltipCustom />} />
        <Legend
          layout="vertical"
          align="right"
          verticalAlign="middle"
          formatter={(value, entry: any) => (
            <span style={{ fontSize: 12, fontFamily: 'var(--font-body)', color: 'var(--surco)' }}>
              {value} <span style={{ color: 'var(--polvo)' }}>({entry.payload.porcentaje}%)</span>
            </span>
          )}
        />
      </PieChart>
    </ResponsiveContainer>
  )
}

// ── 2. Evolución de costos acumulados (área) ──────────────────────
export function GraficoEvolucionCostos({ semanas = 12 }: { semanas?: number }) {
  const [data, setData]     = useState<any[]>([])
  const [cargando, setCarg] = useState(true)

  useEffect(() => {
    api.costos.evolucion(semanas)
      .then((r) => setData(
        r.map((s: any) => ({
          semana:    new Date(s.semana).toLocaleDateString('es-AR', { day: '2-digit', month: 'short' }),
          acumulado: s.acumulado,
          semanal:   s.total,
        }))
      ))
      .finally(() => setCarg(false))
  }, [semanas])

  if (cargando) return <div className="loading">Cargando evolución...</div>
  if (!data.length) return <div className="vacio">Sin movimientos registrados en este período</div>

  return (
    <ResponsiveContainer width="100%" height={260}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
        <defs>
          <linearGradient id="gradAcumulado" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%"  stopColor="#2D5A27" stopOpacity={0.35} />
            <stop offset="100%" stopColor="#2D5A27" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="#D4CCBF" strokeDasharray="3 3" vertical={false} />
        <XAxis
          dataKey="semana"
          tick={{ fontSize: 11, fontFamily: 'IBM Plex Mono', fill: '#8A7A6A' }}
          axisLine={{ stroke: '#D4CCBF' }}
          tickLine={false}
        />
        <YAxis
          tick={{ fontSize: 11, fontFamily: 'IBM Plex Mono', fill: '#8A7A6A' }}
          axisLine={false}
          tickLine={false}
          width={56}
          tickFormatter={(v) => `$${v >= 1000 ? `${Math.round(v/1000)}k` : v}`}
        />
        <Tooltip content={<TooltipCustom />} />
        <Area
          type="monotone"
          dataKey="acumulado"
          name="Acumulado"
          stroke="#2D5A27"
          strokeWidth={2}
          fill="url(#gradAcumulado)"
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}

// ── 3. Costo por hectárea vs presupuesto, por lote (barras) ───────
export function GraficoCostoPorLote({ costos }: { costos: any[] }) {
  if (!costos.length) return <div className="vacio">Sin campañas activas</div>

  const data = costos.map(c => ({
    lote:        c.lote,
    costoUsdHa:  c.costoUsdHa,
    presupuesto: c.presupuestoHa ?? 0,
  }))

  return (
    <ResponsiveContainer width="100%" height={Math.max(220, data.length * 56)}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
        <CartesianGrid stroke="#D4CCBF" strokeDasharray="3 3" horizontal={false} />
        <XAxis
          type="number"
          tick={{ fontSize: 11, fontFamily: 'IBM Plex Mono', fill: '#8A7A6A' }}
          axisLine={{ stroke: '#D4CCBF' }}
          tickLine={false}
          tickFormatter={(v) => `$${v}`}
        />
        <YAxis
          type="category"
          dataKey="lote"
          tick={{ fontSize: 12, fontFamily: 'Inter', fill: '#1A1A1A' }}
          axisLine={false}
          tickLine={false}
          width={90}
        />
        <Tooltip content={<TooltipCustom />} />
        <Legend
          formatter={(value) => (
            <span style={{ fontSize: 12, fontFamily: 'var(--font-body)', color: 'var(--surco)' }}>{value}</span>
          )}
        />
        <Bar dataKey="presupuesto" name="Presupuesto/ha" fill="#D4CCBF" radius={[0, 4, 4, 0]} barSize={14} />
        <Bar dataKey="costoUsdHa"  name="Costo real/ha"  radius={[0, 4, 4, 0]} barSize={14}>
          {data.map((d, i) => (
            <Cell key={i} fill={d.costoUsdHa > d.presupuesto && d.presupuesto > 0 ? '#993C1D' : '#2D5A27'} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}
