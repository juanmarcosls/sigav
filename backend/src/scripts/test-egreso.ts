// backend/src/scripts/test-egreso.ts
// Simula el registro de un egreso SIN pasar por WhatsApp ni Whisper.
// Útil para probar que el cálculo de costos funciona antes de conectar WhatsApp real.
// Ejecutar: npx ts-node src/scripts/test-egreso.ts

import { prisma } from '../config/prisma'
import { obtenerCotizacionDolar } from '../modules/cotizacion/cotizacion.service'
import * as dotenv from 'dotenv'
dotenv.config()

async function main() {
  console.log('🧪 Simulando un egreso completo (Gasoil en El Tala)\n')

  // 1. Buscar usuario, lote, insumo y depósito del seed
  const usuario = await prisma.usuario.findUnique({ where: { telefono: '5493516000000' } })
  const lote     = await prisma.lote.findUnique({ where: { id: 'lote-el-tala' } })
  const insumo   = await prisma.insumo.findUnique({ where: { id: 'insumo-gasoil' } })
  const deposito = await prisma.deposito.findUnique({ where: { id: 'deposito-tanque-gasoil' } })
  const campana  = await prisma.campana.findFirst({ where: { loteId: 'lote-el-tala', fechaFin: null } })

  if (!usuario || !lote || !insumo || !deposito) {
    console.error('❌ Faltan datos base. Corré primero: npm run db:seed')
    process.exit(1)
  }

  console.log(`Usuario:  ${usuario.nombre}`)
  console.log(`Lote:     ${lote.nombre}`)
  console.log(`Insumo:   ${insumo.nombre}`)
  console.log(`Depósito: ${deposito.nombre}`)
  console.log(`Campaña:  ${campana?.nombre ?? '(sin campaña activa)'}\n`)

  // 2. Cantidad simulada del egreso
  const cantidad = 300 // 300 litros de gasoil, como en el ejemplo original

  // 3. Buscar el precio de stock cargado en el seed
  const stockActual = await prisma.stockActual.findUnique({
    where: { insumoId_depositoId: { insumoId: insumo.id, depositoId: deposito.id } },
  })

  if (!stockActual?.costoUsd) {
    console.error('❌ El insumo no tiene precio de referencia. Revisá el seed.')
    process.exit(1)
  }

  // 4. Cotización del dólar
  const { promedio: cotizacionDolar } = await obtenerCotizacionDolar()
  console.log(`💵 Cotización dólar: ${cotizacionDolar}`)

  const montoUsd = Math.round(stockActual.costoUsd * cantidad * 100) / 100
  const montoArs = Math.round(montoUsd * cotizacionDolar * 100) / 100

  console.log(`📊 Cálculo: ${cantidad} litros × USD ${stockActual.costoUsd}/litro = USD ${montoUsd} (≈ ARS ${montoArs})\n`)

  // 5. Registrar todo en una transacción (igual que el worker real)
  await prisma.$transaction(async (tx) => {
    const movimiento = await tx.movimientoStock.create({
      data: {
        tipo:              'EGRESO',
        cantidad,
        insumoId:          insumo.id,
        depositoId:        deposito.id,
        loteId:            lote.id,
        campanaId:         campana?.id,
        usuarioId:         usuario.id,
        observaciones:     'Aplicación simulada — prueba de cálculo de costos',
        fechaLabor:        new Date(),
        precioUnitarioUsd: stockActual.costoUsd,
        cotizacionUsd:     cotizacionDolar,
      },
    })

    await tx.stockActual.update({
      where: { insumoId_depositoId: { insumoId: insumo.id, depositoId: deposito.id } },
      data:  { cantidad: { decrement: cantidad } },
    })

    if (campana) {
      await tx.costoLote.create({
        data: {
          campanaId:      campana.id,
          movimientoId:   movimiento.id,
          categoriaGasto: 'COMBUSTIBLE',
          descripcion:    `Aplicación simulada — ${cantidad} litros de ${insumo.nombre}`,
          montoUsd,
          montoArs,
        },
      })
      console.log('✅ CostoLote creado correctamente')
    } else {
      console.log('⚠️  No hay campaña activa en este lote, no se generó CostoLote')
    }

    console.log(`✅ Movimiento de stock creado: ${movimiento.id}`)
  })

  console.log('\n🎉 Listo. Recargá el dashboard — el gráfico de evolución y la torta ya deberían tener datos.')
}

main()
  .catch((e) => console.error('❌ Error:', e))
  .finally(() => prisma.$disconnect())
