// backend/src/modules/audio/audio.routes.ts
//
// Recibe un audio grabado desde el navegador (WebM/OGG),
// lo manda a Gemini para transcripción + extracción de entidades,
// y registra el movimiento en la base de datos.

import { FastifyInstance } from 'fastify'
import { prisma } from '../../config/prisma'
import { logger } from '../../utils/logger'
import { procesarAudioConGemini } from '../ia/gemini.service'
import {
  resolverLote,
  resolverInsumo,
  resolverDepositoPrincipal,
  resolverCampanaActiva,
  validarStock,
} from '../ia/resolver.service'
import { obtenerCotizacionDolar } from '../cotizacion/cotizacion.service'
import { CategoriaGasto } from '@prisma/client'

export async function audioRoutes(app: FastifyInstance) {
  // Registrar parser para tipos de audio
  app.addContentTypeParser(/^audio\//, { parseAs: 'buffer' }, function (_req, body, done) {
    done(null, body)
  })

  const auth = { onRequest: [app.authenticate] }

  // ── POST /api/audio/procesar ──────────────────────────────────
  // Recibe el audio en formato multipart/form-data con el campo "audio"
  app.post('/procesar', {
    ...auth,
    config: { rawBody: true },
  }, async (request, reply) => {
    const { usuarioId, organizacionId } = request.user as any

    // Leer el body como buffer raw (el audio viene como binario)
    const contentType = request.headers['content-type'] ?? ''

    if (!contentType.includes('audio/') && !contentType.includes('application/octet-stream')) {
      return reply.code(400).send({ error: 'Se esperaba un archivo de audio' })
    }

    const audioBuffer = await request.body as Buffer
    if (!audioBuffer || audioBuffer.length === 0) {
      return reply.code(400).send({ error: 'Audio vacío' })
    }

    // Detectar el mime type del audio
    const mimeType = contentType.split(';')[0].trim() || 'audio/webm'

    logger.info(`Audio recibido desde navegador: ${audioBuffer.length} bytes, tipo: ${mimeType}`)

    // Crear registro del audio en DB
    const audioRegistro = await prisma.audioRegistro.create({
      data: {
        usuarioId,
        organizacionId,
        urlAudio:      'browser-upload',
        estadoProceso: 'EXTRAYENDO',
      },
    })

    try {
      // Procesar con Gemini (transcripción + extracción en una sola llamada)
      const entidad = await procesarAudioConGemini(audioBuffer, mimeType)

      await prisma.audioRegistro.update({
        where: { id: audioRegistro.id },
        data: {
          transcripcion: entidad.transcripcion,
          entidadesJson: entidad as any,
        },
      })

      // Si no es un egreso claro, devolver para confirmación del usuario
      if (entidad.tipo !== 'egreso_insumo' || entidad.confianza === 'baja') {
        await prisma.audioRegistro.update({
          where: { id: audioRegistro.id },
          data:  { estadoProceso: 'VALIDANDO' },
        })
        return reply.send({
          ok:            false,
          requiereConfirmacion: true,
          transcripcion: entidad.transcripcion,
          mensaje:       entidad.mensajeConfirmacion,
          tipo:          entidad.tipo,
          datos:         entidad.datos,
          advertencias:  entidad.advertencias,
          audioId:       audioRegistro.id,
        })
      }

      // Resolver entidades contra la DB
      const datos = entidad.datos as any

      const lote    = datos.lote    ? await resolverLote(datos.lote, organizacionId)       : null
      const insumo  = datos.insumo  ? await resolverInsumo(datos.insumo, organizacionId)   : null
      const deposito = await resolverDepositoPrincipal(organizacionId)

      // Si faltan datos críticos, pedir confirmación
      if (!lote || !insumo || !deposito) {
        await prisma.audioRegistro.update({
          where: { id: audioRegistro.id },
          data:  { estadoProceso: 'VALIDANDO' },
        })
        return reply.send({
          ok:            false,
          requiereConfirmacion: true,
          transcripcion: entidad.transcripcion,
          mensaje:       entidad.mensajeConfirmacion,
          tipo:          entidad.tipo,
          datos:         entidad.datos,
          advertencias:  [
            ...entidad.advertencias,
            !lote    ? `No se encontró el lote "${datos.lote}"` : '',
            !insumo  ? `No se encontró el insumo "${datos.insumo}"` : '',
          ].filter(Boolean),
          audioId:       audioRegistro.id,
        })
      }

      // Verificar stock
      const { ok: stockOk, disponible } = await validarStock(insumo.id, deposito.id, datos.cantidad)
      if (!stockOk) {
        return reply.send({
          ok:            false,
          requiereConfirmacion: true,
          transcripcion: entidad.transcripcion,
          mensaje:       `⚠️ Stock insuficiente de ${insumo.nombre}. Disponible: ${disponible} ${insumo.unidad.toLowerCase()}. ¿Registrarlo igual?`,
          tipo:          entidad.tipo,
          datos:         entidad.datos,
          advertencias:  [`Stock insuficiente: disponible ${disponible}, requerido ${datos.cantidad}`],
          audioId:       audioRegistro.id,
        })
      }

      // Calcular costo
      const stockActual = await prisma.stockActual.findUnique({
        where: { insumoId_depositoId: { insumoId: insumo.id, depositoId: deposito.id } },
      })
      const campana = await resolverCampanaActiva(lote.id)
      const { promedio: cotizacionDolar } = await obtenerCotizacionDolar()

      let precioUnitarioUsd = stockActual?.costoUsd ?? null
      if (!precioUnitarioUsd && stockActual?.costoArs) {
        precioUnitarioUsd = stockActual.costoArs / cotizacionDolar
      }
      const montoUsd = Math.round((precioUnitarioUsd ?? 0) * datos.cantidad * 100) / 100
      const montoArs = Math.round(montoUsd * cotizacionDolar * 100) / 100

      // Registrar en la base de datos
      await prisma.$transaction(async (tx) => {
        const movimiento = await tx.movimientoStock.create({
          data: {
            tipo:              'EGRESO',
            cantidad:          datos.cantidad,
            insumoId:          insumo.id,
            depositoId:        deposito.id,
            loteId:            lote.id,
            campanaId:         campana?.id,
            usuarioId,
            audioId:           audioRegistro.id,
            observaciones:     datos.laborRealizada || `Registro por voz: ${entidad.transcripcion?.substring(0, 100)}`,
            fechaLabor:        datos.fecha ? new Date(datos.fecha) : new Date(),
            precioUnitarioUsd: precioUnitarioUsd ?? undefined,
            cotizacionUsd:     cotizacionDolar,
          },
        })

        await tx.stockActual.upsert({
          where:  { insumoId_depositoId: { insumoId: insumo.id, depositoId: deposito.id } },
          update: { cantidad: { decrement: datos.cantidad } },
          create: { insumoId: insumo.id, depositoId: deposito.id, cantidad: -datos.cantidad },
        })

        if (campana) {
          const categoria = mapearCategoria(insumo.categoria)
          await tx.costoLote.create({
            data: {
              campanaId:      campana.id,
              movimientoId:   movimiento.id,
              categoriaGasto: categoria,
              descripcion:    `${datos.laborRealizada || 'Registro por voz'} — ${datos.cantidad} ${insumo.unidad.toLowerCase()} de ${insumo.nombre}`,
              montoUsd,
              montoArs,
            },
          })
        }

        await tx.audioRegistro.update({
          where: { id: audioRegistro.id },
          data:  { estadoProceso: 'COMPLETADO', procesadoEn: new Date() },
        })
      })

      const stockRestante = disponible - datos.cantidad

      return reply.send({
        ok:            true,
        transcripcion: entidad.transcripcion,
        mensaje:       `✅ Registrado: ${datos.cantidad} ${insumo.unidad.toLowerCase()} de ${insumo.nombre} en ${lote.nombre}.\n📦 Stock restante: ${stockRestante} ${insumo.unidad.toLowerCase()}`,
        datos: {
          insumo:   insumo.nombre,
          cantidad: datos.cantidad,
          unidad:   insumo.unidad,
          lote:     lote.nombre,
        },
        audioId: audioRegistro.id,
      })

   } catch (error) {
  logger.error('Error procesando audio del navegador:', error)
  await prisma.audioRegistro.update({
    where: { id: audioRegistro.id },
    data:  { estadoProceso: 'ERROR', errorMensaje: String(error) },
  })

  // Detectar error de quota de Gemini específicamente
  const esQuota = String(error).includes('429') || String(error).includes('quota')
  
  return reply.code(esQuota ? 429 : 500).send({
    error: esQuota
      ? 'El servicio de IA está temporalmente saturado. Esperá unos minutos e intentá de nuevo.'
      : 'No se pudo procesar el audio. Intentá de nuevo.',
  })
}

function mapearCategoria(categoriaInsumo: string): CategoriaGasto {
  const mapa: Record<string, CategoriaGasto> = {
    'COMBUSTIBLE':             'COMBUSTIBLE',
    'AGROQUIMICO_HERBICIDA':   'PROTECCION_CULTIVO',
    'AGROQUIMICO_INSECTICIDA': 'PROTECCION_CULTIVO',
    'AGROQUIMICO_FUNGICIDA':   'PROTECCION_CULTIVO',
    'FERTILIZANTE':            'FERTILIZACION',
    'SEMILLA':                 'SEMILLA',
  }
  return mapa[categoriaInsumo] ?? 'OTRO'
}})}