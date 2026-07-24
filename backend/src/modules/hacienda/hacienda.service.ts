// backend/src/modules/hacienda/hacienda.service.ts
//
// Lógica de negocio de un movimiento de hacienda, extraída de
// hacienda.routes.ts para reusarla desde audio.routes.ts (voz).
//
// A diferencia de granos, acá NO hay una rama de "venta" con registro
// económico: el schema no tiene un modelo Venta de hacienda, así que
// "vendimos 20 novillos" solo mueve StockHacienda, igual que compra/
// consumo/muerte/nacimiento.

import { prisma } from '../../config/prisma'
import { CategoriaHacienda, TipoMovimientoHacienda } from '@prisma/client'
import { ErrorNegocio } from '../../utils/errores'

interface RegistrarMovimientoHaciendaInput {
  organizacionId: string
  usuarioId: string
  categoria: CategoriaHacienda
  tipo: TipoMovimientoHacienda
  cantidad: number
  pesoPromedioKg?: number
  documento?: string
  observaciones?: string
  audioId?: string
  fechaLabor?: Date
}

const ETIQUETAS: Record<TipoMovimientoHacienda, string> = {
  NACIMIENTO: 'Nacieron',
  COMPRA:     'Ingresaron (compra)',
  VENTA:      'Salieron (venta)',
  CONSUMO:    'Salieron (consumo)',
  MUERTE:     'Se registraron muertes de',
}

export async function registrarMovimientoHacienda(input: RegistrarMovimientoHaciendaInput) {
  const { organizacionId, usuarioId, categoria, tipo, cantidad, pesoPromedioKg, documento, observaciones, audioId, fechaLabor } = input

  const esSalida = tipo === 'VENTA' || tipo === 'CONSUMO' || tipo === 'MUERTE'

  if (esSalida) {
    const stockActual = await prisma.stockHacienda.findUnique({
      where: { organizacionId_categoria: { organizacionId, categoria } },
    })
    const disponible = stockActual?.cantidad ?? 0
    if (disponible < cantidad) {
      throw new ErrorNegocio(
        `No hay suficientes cabezas de ${categoria.toLowerCase()}. Disponible: ${disponible}, se pidió sacar ${cantidad}.`
      )
    }
  }

  const incremento = esSalida ? -cantidad : cantidad

  await prisma.$transaction(async (tx) => {
    await tx.movimientoHacienda.create({
      data: {
        organizacionId, categoria, tipo, cantidad, pesoPromedioKg, documento, observaciones,
        usuarioId, audioId,
        fechaLabor: fechaLabor ?? new Date(),
      },
    })

    await tx.stockHacienda.upsert({
      where:  { organizacionId_categoria: { organizacionId, categoria } },
      update: {
        cantidad: { increment: incremento },
        ...(pesoPromedioKg !== undefined && !esSalida && { pesoPromedioKg }),
      },
      create: {
        organizacionId, categoria,
        cantidad: incremento < 0 ? 0 : incremento,
        pesoPromedioKg,
      },
    })
  })

  return { mensaje: `✅ ${ETIQUETAS[tipo]} ${cantidad} cabeza(s) de ${categoria.toLowerCase()}.` }
}
