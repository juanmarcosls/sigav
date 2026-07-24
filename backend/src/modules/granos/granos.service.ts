// backend/src/modules/granos/granos.service.ts
//
// Lógica de negocio de un movimiento de grano, extraída de granos.routes.ts
// para poder reusarla también desde el flujo de carga por voz
// (audio.routes.ts) sin duplicar la validación de stock ni la transacción.
//
// Decisión de producto (confirmada): una SALIDA_VENTA de grano no solo
// descuenta StockGrano, también crea el registro económico en el modelo
// Venta (el mismo que usa la pantalla de ventas/ingreso económico).

import { prisma } from '../../config/prisma'
import { TipoCultivo, TipoMovimientoGrano } from '@prisma/client'
import { obtenerCotizacionDolar } from '../cotizacion/cotizacion.service'
import { ErrorNegocio } from '../../utils/errores'

interface RegistrarMovimientoGranoInput {
  organizacionId: string
  usuarioId: string
  cultivo: TipoCultivo
  depositoId: string
  tipo: TipoMovimientoGrano
  toneladas: number
  humedad?: number
  documento?: string
  observaciones?: string
  audioId?: string
  fechaLabor?: Date
  // Requerido si tipo === 'SALIDA_VENTA' — sin esto no se puede crear
  // el registro Venta (totalUsd es NOT NULL en el schema).
  venta?: { precioTon: number; moneda: 'ARS' | 'USD' }
}

export async function registrarMovimientoGrano(input: RegistrarMovimientoGranoInput) {
  const {
    organizacionId, usuarioId, cultivo, depositoId, tipo, toneladas,
    humedad, documento, observaciones, audioId, fechaLabor, venta,
  } = input

  const deposito = await prisma.deposito.findFirst({ where: { id: depositoId, organizacionId } })
  if (!deposito) throw new ErrorNegocio('El depósito/silo seleccionado no es válido')

  // Las salidas (venta/consumo) no pueden dejar el stock en negativo
  if (tipo !== 'INGRESO_COSECHA') {
    const stockActual = await prisma.stockGrano.findUnique({
      where: { cultivo_depositoId: { cultivo, depositoId } },
    })
    const disponible = stockActual?.toneladas ?? 0
    if (disponible < toneladas) {
      throw new ErrorNegocio(
        `Stock insuficiente de ${cultivo.toLowerCase()} en ${deposito.nombre}. Disponible: ${disponible} tn.`
      )
    }
  }

  if (tipo === 'SALIDA_VENTA' && !venta) {
    throw new ErrorNegocio('Falta el precio por tonelada para registrar la venta.')
  }

  const incremento = tipo === 'INGRESO_COSECHA' ? toneladas : -toneladas

  const { ventaCreada } = await prisma.$transaction(async (tx) => {
    await tx.movimientoGrano.create({
      data: {
        cultivo, depositoId, tipo, toneladas, humedad, documento, observaciones,
        usuarioId, audioId,
        fechaLabor: fechaLabor ?? new Date(),
      },
    })

    await tx.stockGrano.upsert({
      where:  { cultivo_depositoId: { cultivo, depositoId } },
      update: { toneladas: { increment: incremento } },
      create: { cultivo, depositoId, toneladas: incremento < 0 ? 0 : incremento },
    })

    let ventaCreada = null
    if (tipo === 'SALIDA_VENTA' && venta) {
      const { promedio: cotizacionDolar } = await obtenerCotizacionDolar()
      const totalUsd = venta.moneda === 'USD'
        ? venta.precioTon * toneladas
        : (venta.precioTon * toneladas) / cotizacionDolar
      const totalArs = venta.moneda === 'ARS'
        ? venta.precioTon * toneladas
        : venta.precioTon * toneladas * cotizacionDolar

      ventaCreada = await tx.venta.create({
        data: {
          cultivo,
          organizacionId,
          toneladas,
          precioTon: venta.precioTon,
          totalUsd: Math.round(totalUsd * 100) / 100,
          totalArs: Math.round(totalArs * 100) / 100,
        },
      })
    }

    return { ventaCreada }
  })

  const verbo = tipo === 'INGRESO_COSECHA' ? 'Ingresaron'
              : tipo === 'SALIDA_VENTA'    ? 'Salieron (venta)'
              : 'Salieron (consumo)'
  const detalleVenta = ventaCreada ? ` — USD ${ventaCreada.totalUsd} total` : ''

  return {
    deposito,
    ventaCreada,
    mensaje: `✅ ${verbo} ${toneladas} tn de ${cultivo.toLowerCase()} en ${deposito.nombre}${detalleVenta}.`,
  }
}
