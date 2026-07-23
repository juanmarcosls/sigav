import { FastifyInstance } from 'fastify'
import { prisma } from '../../config/prisma'
import { requiereRol, ROLES_LECTURA_FINANCIERA } from '../../utils/permisos'

export async function costosRoutes(app: FastifyInstance) {
  // Endpoints exclusivos de la pantalla "Costos" (desglose y
  // evolucion) -> info financiera de detalle: ADMIN, AGRONOMO, CONTABLE.
  const soloFinanciero = { onRequest: [app.authenticate, requiereRol(...ROLES_LECTURA_FINANCIERA)] }

  // /lotes y /dashboard se dejan abiertos a todos los roles porque
  // alimentan tambien el Dashboard de Inicio y la pantalla de Lotes,
  // que hoy ve todo el mundo (incluido OPERARIO). Si el negocio decide
  // que el operario no debe ver $ en absoluto, hay que:
  //   1) gatear estos dos tambien con soloFinanciero, y
  //   2) en el frontend, mostrarle a OPERARIO una version de
  //      Inicio/Lotes sin las columnas de Costo/ha y Presupuesto.
  const auth = { onRequest: [app.authenticate] }

  // ── GET /api/costos/resumen — resumen general de la campaña ───
  app.get('/resumen', soloFinanciero, async (request, reply) => {
    const { organizacionId } = request.user as any

    // Costos agrupados por categoría en todas las campañas activas
    const costos = await prisma.costoLote.groupBy({
      by:    ['categoriaGasto'],
      where: { campana: { lote: { campo: { organizacionId } }, fechaFin: null } },
      _sum:  { montoUsd: true, montoArs: true },
      orderBy: { _sum: { montoUsd: 'desc' } },
    })

    const totalUsd = costos.reduce((sum, c) => sum + (c._sum.montoUsd ?? 0), 0)

    return reply.send({
      totalUsd: Math.round(totalUsd * 100) / 100,
      porCategoria: costos.map(c => ({
        categoria:  c.categoriaGasto,
        montoUsd:   Math.round((c._sum.montoUsd ?? 0) * 100) / 100,
        montoArs:   Math.round((c._sum.montoArs ?? 0) * 100) / 100,
        porcentaje: totalUsd > 0
          ? Math.round(((c._sum.montoUsd ?? 0) / totalUsd) * 10000) / 100
          : 0,
      })),
    })
  })

  // ── GET /api/costos/lotes — costo por hectárea de cada lote ───
  // (abierto a todos los roles — ver nota arriba)
  app.get('/lotes', auth, async (request, reply) => {
    const { organizacionId } = request.user as any

    const campanas = await prisma.campana.findMany({
      where: {
        fechaFin: null,
        lote:     { campo: { organizacionId } },
      },
      include: {
        lote:   { select: { nombre: true, hectareas: true } },
        costos: { select: { montoUsd: true, categoriaGasto: true } },
      },
    })

    const resultado = campanas.map(c => {
      const costoTotal = c.costos.reduce((sum, x) => sum + x.montoUsd, 0)
      const costoHa    = c.lote.hectareas > 0 ? costoTotal / c.lote.hectareas : 0
      const desvio     = c.presupuesto ? costoHa - c.presupuesto : null

      // Punto de equilibrio: cuántos qq/ha necesito para cubrir los costos
      // Precio de referencia soja ~= USD 240/tn = USD 24/qq
      const PRECIO_SOJA_QQ = 24
      const peQuintales = costoHa > 0 ? costoHa / PRECIO_SOJA_QQ : 0

      return {
        lote:          c.lote.nombre,
        hectareas:     c.lote.hectareas,
        campana:       c.nombre,
        cultivo:       c.cultivo,
        costoTotalUsd: Math.round(costoTotal * 100) / 100,
        costoUsdHa:    Math.round(costoHa * 100) / 100,
        presupuestoHa: c.presupuesto,
        desvioUsdHa:   desvio !== null ? Math.round(desvio * 100) / 100 : null,
        alerta:        desvio !== null && desvio > 0,
        puntoEquilibrioQqHa: Math.round(peQuintales * 10) / 10,
      }
    })

    // Ordenar: primero los que tienen desvío positivo (sobre presupuesto)
    resultado.sort((a, b) => (b.desvioUsdHa ?? 0) - (a.desvioUsdHa ?? 0))

    return reply.send(resultado)
  })

  // ── GET /api/costos/evolucion — costos acumulados por semana ──
  app.get('/evolucion', soloFinanciero, async (request, reply) => {
    const { organizacionId }     = request.user as any
    const { campanaId, semanas = 12 } = request.query as any

    const desde = new Date()
    desde.setDate(desde.getDate() - semanas * 7)

    const costos = await prisma.costoLote.findMany({
      where: {
        fechaRegistro: { gte: desde },
        campana: {
          ...(campanaId ? { id: campanaId } : {}),
          lote: { campo: { organizacionId } },
        },
      },
      select: { fechaRegistro: true, montoUsd: true, categoriaGasto: true },
      orderBy: { fechaRegistro: 'asc' },
    })

    // Agrupar por semana
    const porSemana: Record<string, { semana: string; total: number; acumulado: number }> = {}
    let acumulado = 0

    for (const c of costos) {
      const semana = inicioSemana(c.fechaRegistro)
      if (!porSemana[semana]) {
        porSemana[semana] = { semana, total: 0, acumulado: 0 }
      }
      porSemana[semana].total += c.montoUsd
    }

    // Calcular acumulado
    for (const key of Object.keys(porSemana).sort()) {
      acumulado += porSemana[key].total
      porSemana[key].acumulado = Math.round(acumulado * 100) / 100
      porSemana[key].total     = Math.round(porSemana[key].total * 100) / 100
    }

    return reply.send(Object.values(porSemana))
  })

  // ── GET /api/costos/dashboard — todo en una sola llamada ──────
  // Endpoint optimizado para cargar el dashboard con una sola request.
  // Abierto a todos los roles (ver nota arriba).
  app.get('/dashboard', auth, async (request, reply) => {
    const { organizacionId } = request.user as any

    const [stockAlertas, campanas, movimientosRecientes, audiosRecientes] =
      await prisma.$transaction([

        // Insumos con stock bajo
        prisma.stockActual.findMany({
          where:   { deposito: { organizacionId }, cantidad: { lte: 100 } },
          include: { insumo: { select: { nombre: true, unidad: true } } },
          take:    5,
        }),

        // Campañas activas con su costo actual
        prisma.campana.findMany({
          where:   { fechaFin: null, lote: { campo: { organizacionId } } },
          include: {
            lote:   { select: { nombre: true, hectareas: true } },
            costos: { select: { montoUsd: true } },
          },
        }),

        // Últimos 5 movimientos
        prisma.movimientoStock.findMany({
          where:   { deposito: { organizacionId } },
          include: {
            insumo:  { select: { nombre: true, unidad: true } },
            lote:    { select: { nombre: true } },
            usuario: { select: { nombre: true } },
          },
          orderBy: { fechaRegistro: 'desc' },
          take:    5,
        }),

        // Últimos audios procesados
        prisma.audioRegistro.findMany({
          where:   { organizacionId },
          select: {
            id:            true,
            estadoProceso: true,
            transcripcion: true,
            creadoEn:      true,
            procesadoEn:   true,
          },
          orderBy: { creadoEn: 'desc' },
          take:    5,
        }),
      ])

    // Calcular KPIs de campañas
    const kpiCampanas = campanas.map(c => {
      const costoTotal = c.costos.reduce((sum, x) => sum + x.montoUsd, 0)
      const costoHa    = c.lote.hectareas > 0 ? costoTotal / c.lote.hectareas : 0
      return {
        lote:      c.lote.nombre,
        campana:   c.nombre,
        costoHa:   Math.round(costoHa * 100) / 100,
        presupuesto: c.presupuesto,
        alerta:    c.presupuesto ? costoHa > c.presupuesto : false,
      }
    })

    return reply.send({
      alertasStock:       stockAlertas.map(s => ({
        insumo:   s.insumo.nombre,
        cantidad: s.cantidad,
        unidad:   s.insumo.unidad,
      })),
      campanas:            kpiCampanas,
      movimientosRecientes,
      audiosRecientes,
    })
  })
}

// ── Helper ────────────────────────────────────────────────────────
function inicioSemana(fecha: Date): string {
  const d = new Date(fecha)
  const dia = d.getDay()
  const diff = d.getDate() - dia + (dia === 0 ? -6 : 1)
  d.setDate(diff)
  return d.toISOString().split('T')[0]
}
