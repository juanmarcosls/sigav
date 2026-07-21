// backend/prisma/seed.ts
// Ejecutar: npx ts-node prisma/seed.ts

import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  console.log('🌱 Iniciando seed...')

  // ── 1. Organización ───────────────────────────────────────────
  const org = await prisma.organizacion.upsert({
    where:  { cuit: '20-12345678-9' },
    update: {},
    create: {
      nombre: 'Establecimiento Don Facu',
      cuit:   '20-12345678-9',
      plan:   'PRO',
    },
  })
  console.log(`✅ Organización: ${org.nombre}`)

  // ── 2. Usuario administrador ──────────────────────────────────
  // IMPORTANTE: reemplazá el telefono con tu número real de WhatsApp
  // Formato: código de país + código de área + número (sin +, sin 0, sin 15)
  // Ejemplo Argentina Córdoba: 5493516XXXXXXX
  const usuario = await prisma.usuario.upsert({
    where:  { telefono: '5493576525212' },
    update: {},
    create: {
      nombre:         'Juan Marcos',
      telefono:       '5493576525212',   // ← CAMBIÁ ESTO por tu número real
      email:          'juanmarcoslemossmit@gmail.com',
      rol:            'ADMIN',
      organizacionId: org.id,
    },
  })
  console.log(`✅ Usuario: ${usuario.nombre} (${usuario.telefono})`)

  // ── 3. Campo ──────────────────────────────────────────────────
  const campo = await prisma.campo.upsert({
    where:  { id: 'campo-principal' },
    update: {},
    create: {
      id:             'campo-principal',
      nombre:         'La Argentina',
      hectareas:      500,
      provincia:      'Córdoba',
      partido:        'Río Segundo',
      organizacionId: org.id,
    },
  })
  console.log(`✅ Campo: ${campo.nombre} (${campo.hectareas} has)`)

  // ── 4. Lotes ──────────────────────────────────────────────────
  const lotesData = [
    {
      id:        'lote-el-tala',
      nombre:    'El Tala',
      hectareas: 80,
      aliases:   ['el tala', 'tala', 'lote el tala', 'lote tala'],
    },
    {
      id:        'lote-la-paloma',
      nombre:    'La Paloma',
      hectareas: 120,
      aliases:   ['la paloma', 'paloma', 'lote la paloma'],
    },
    {
      id:        'lote-norte',
      nombre:    'Lote Norte',
      hectareas: 150,
      aliases:   ['norte', 'lote norte', 'el norte'],
    },
    {
      id:        'lote-potrero-viejo',
      nombre:    'Potrero Viejo',
      hectareas: 150,
      aliases:   ['potrero viejo', 'el potrero', 'potrero'],
    },
  ]

  for (const loteData of lotesData) {
    const lote = await prisma.lote.upsert({
      where:  { id: loteData.id },
      update: { aliases: loteData.aliases },
      create: { ...loteData, campoId: campo.id },
    })
    console.log(`✅ Lote: ${lote.nombre} (${lote.hectareas} has)`)
  }

  // ── 5. Depósitos ──────────────────────────────────────────────
  const depositos = [
    {
      id:     'deposito-galpon-principal',
      nombre: 'Galpón Principal',
      tipo:   'GALPON' as const,
    },
    {
      id:     'deposito-tanque-gasoil',
      nombre: 'Tanque Gasoil',
      tipo:   'TANQUE_COMBUSTIBLE' as const,
    },
  ]

  for (const dep of depositos) {
    const deposito = await prisma.deposito.upsert({
      where:  { id: dep.id },
      update: {},
      create: { ...dep, campoId: campo.id, organizacionId: org.id },
    })
    console.log(`✅ Depósito: ${deposito.nombre}`)
  }

  // ── 6. Insumos ────────────────────────────────────────────────
  const insumosData = [
    {
      id:         'insumo-gasoil',
      nombre:     'Gasoil',
      categoria:  'COMBUSTIBLE' as const,
      unidad:     'LITROS' as const,
      aliases:    ['gasoil', 'gas oil', 'combustible', 'diesel', 'gasoíl'],
    },
    {
      id:         'insumo-glifosato',
      nombre:     'Glifosato 48%',
      categoria:  'AGROQUIMICO_HERBICIDA' as const,
      unidad:     'LITROS' as const,
      aliases:    ['glifosato', 'glifo', 'roundup', 'round up', 'gli'],
    },
    {
      id:         'insumo-urea',
      nombre:     'Urea',
      categoria:  'FERTILIZANTE' as const,
      unidad:     'KILOS' as const,
      aliases:    ['urea', 'fertilizante urea'],
    },
    {
      id:         'insumo-24d',
      nombre:     '2,4-D Amina',
      categoria:  'AGROQUIMICO_HERBICIDA' as const,
      unidad:     'LITROS' as const,
      aliases:    ['2,4-d', '2 4 d', 'dos cuatro', 'dos cuatro d', '24d'],
    },
    {
      id:         'insumo-atrazina',
      nombre:     'Atrazina 90%',
      categoria:  'AGROQUIMICO_HERBICIDA' as const,
      unidad:     'KILOS' as const,
      aliases:    ['atrazina', 'atrazine'],
    },
    {
      id:         'insumo-soja',
      nombre:     'Semilla Soja',
      categoria:  'SEMILLA' as const,
      unidad:     'KILOS' as const,
      aliases:    ['semilla soja', 'soja', 'semilla de soja', 'bolsas de soja'],
    },
  ]

  for (const ins of insumosData) {
    const insumo = await prisma.insumo.upsert({
      where:  { id: ins.id },
      update: { aliases: ins.aliases },
      create: { ...ins, organizacionId: org.id },
    })
    console.log(`✅ Insumo: ${insumo.nombre}`)
  }

  // ── 7. Stock inicial (con precio de referencia en USD por unidad) ─
  const stockInicial = [
    { insumoId: 'insumo-gasoil',    depositoId: 'deposito-tanque-gasoil',     cantidad: 2000, costoUsd: 0.95 },  // USD/litro
    { insumoId: 'insumo-glifosato', depositoId: 'deposito-galpon-principal',  cantidad: 500,  costoUsd: 4.20 },  // USD/litro
    { insumoId: 'insumo-urea',      depositoId: 'deposito-galpon-principal', cantidad: 5000, costoUsd: 0.62 },  // USD/kg
    { insumoId: 'insumo-24d',       depositoId: 'deposito-galpon-principal', cantidad: 200,  costoUsd: 5.80 },  // USD/litro
    { insumoId: 'insumo-atrazina',  depositoId: 'deposito-galpon-principal', cantidad: 150,  costoUsd: 3.10 },  // USD/kg
    { insumoId: 'insumo-soja',      depositoId: 'deposito-galpon-principal', cantidad: 3000, costoUsd: 0.55 },  // USD/kg
  ]

  for (const s of stockInicial) {
    await prisma.stockActual.upsert({
      where: {
        insumoId_depositoId: {
          insumoId:   s.insumoId,
          depositoId: s.depositoId,
        },
      },
      update: { costoUsd: s.costoUsd },  // Actualizamos el precio si ya existía el stock
      create: s,
    })
  }
  console.log('✅ Stock inicial cargado (con precios de referencia)')

  // ── 8. Campaña activa en cada lote ───────────────────────────
  const loteIds = ['lote-el-tala', 'lote-la-paloma', 'lote-norte']

  for (const loteId of loteIds) {
    await prisma.campana.upsert({
      where:  { id: `campana-soja-${loteId}` },
      update: {},
      create: {
        id:           `campana-soja-${loteId}`,
        nombre:       'Soja 25/26',
        cultivo:      'SOJA',
        fechaInicio:  new Date('2025-10-01'),
        presupuesto:  280,                   // USD/ha presupuestado
        loteId,
      },
    })
  }
  console.log('✅ Campañas activas creadas (Soja 25/26)')

  console.log('\n🎉 Seed completado exitosamente')
  console.log('─────────────────────────────────────────')
  console.log('📱 Número habilitado:', usuario.telefono)
  console.log('🌾 Lotes disponibles: El Tala, La Paloma, Lote Norte, Potrero Viejo')
  console.log('📦 Stock cargado: Gasoil, Glifosato, Urea, 2,4-D, Atrazina, Semilla Soja')
  console.log('\n👉 Verificá con: npm run db:studio')
}

main()
  .catch((e) => {
    console.error('❌ Error en seed:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
