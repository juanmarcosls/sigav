// frontend/src/hooks/useDashboard.ts
import { useState, useEffect, useCallback } from 'react'
import { api, DashboardData, StockItem, CostoLote } from '../lib/api'

export function useDashboard() {
  const [dashboard, setDashboard]   = useState<DashboardData | null>(null)
  const [stock, setStock]           = useState<StockItem[]>([])
  const [costos, setCostos]         = useState<CostoLote[]>([])
  const [cargando, setCargando]     = useState(true)
  const [error, setError]           = useState<string | null>(null)
  const [ultimaActualizacion, setUltima] = useState<Date | null>(null)

  const cargar = useCallback(async () => {
    try {
      setCargando(true)
      setError(null)

      const [dash, st, cs] = await Promise.all([
        api.dashboard.get(),
        api.stock.listar(),
        api.costos.porLote(),
      ])

      setDashboard(dash)
      setStock(st)
      setCostos(cs)
      setUltima(new Date())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al cargar datos')
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => {
    cargar()
    // Refrescar cada 60 segundos
    const interval = setInterval(cargar, 60_000)
    return () => clearInterval(interval)
  }, [cargar])

  return { dashboard, stock, costos, cargando, error, recargar: cargar, ultimaActualizacion }
}
