// backend/src/scripts/test-ia.ts
// Prueba el flujo de IA con Gemini, usando un archivo de audio real.
// Ejecutar: npx ts-node src/scripts/test-ia.ts
//
// IMPORTANTE: como Gemini procesa audio (no texto suelto), necesitás
// un archivo de audio real. Grabá una nota de voz con tu celular
// diciendo algo como "tiramos 300 litros de gasoil en el lote El Tala",
// pasala a tu PC, y guardala como src/scripts/test-audio.ogg
// (o .mp3/.m4a, ajustando el mimeType más abajo).

import { procesarAudioConGemini } from '../modules/ia/gemini.service'
import { resolverLote, resolverInsumo } from '../modules/ia/resolver.service'
import { prisma } from '../config/prisma'
import * as dotenv from 'dotenv'
import * as fs from 'fs'
import * as path from 'path'

dotenv.config()

const ORG_ID = 'org-test' // Cambiá por el ID real de tu organización

async function main() {
  console.log('🧪 Test del flujo de IA con Gemini — SIGAV\n')
  console.log('═'.repeat(60))

  const audioPath = path.join(__dirname, 'test-audio.ogg')

  if (!fs.existsSync(audioPath)) {
    console.log('❌ No encontré src/scripts/test-audio.ogg')
    console.log('💡 Grabá un audio con tu celular diciendo algo como:')
    console.log('   "Tiramos 300 litros de gasoil en el lote El Tala"')
    console.log('   y guardalo en esa ruta para poder probar.')
    return
  }

  const buffer = fs.readFileSync(audioPath)
  console.log(`🎙️  Audio cargado (${(buffer.length / 1024).toFixed(1)} KB)\n`)

  try {
    const entidad = await procesarAudioConGemini(buffer, 'audio/ogg')

    console.log(`📝 Transcripción: "${entidad.transcripcion}"`)
    console.log(`   Tipo:       ${entidad.tipo}`)
    console.log(`   Confianza:  ${entidad.confianza}`)
    console.log(`   Confirmar:  ${entidad.requiereConfirmacion}`)
    console.log(`   Datos:      ${JSON.stringify(entidad.datos, null, 2).replace(/\n/g, '\n               ')}`)
    console.log(`   Mensaje WA: "${entidad.mensajeConfirmacion}"`)

    if (entidad.advertencias?.length) {
      console.log(`   ⚠️  Advertencias: ${entidad.advertencias.join(', ')}`)
    }

    if (entidad.tipo === 'egreso_insumo' && entidad.datos) {
      const datos = entidad.datos as any

      if (datos.lote) {
        const lote = await resolverLote(datos.lote, ORG_ID).catch(() => null)
        console.log(`   🗺️  Lote resuelto: ${lote ? `✅ ${lote.nombre}` : '❌ No encontrado'}`)
      }

      if (datos.insumo) {
        const insumo = await resolverInsumo(datos.insumo, ORG_ID).catch(() => null)
        console.log(`   📦 Insumo resuelto: ${insumo ? `✅ ${insumo.nombre}` : '❌ No encontrado'}`)
      }
    }

  } catch (error) {
    console.error('❌ Error:', error)
  }

  console.log('\n\n✅ Test completado')
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect())
