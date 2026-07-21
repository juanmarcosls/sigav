// backend/src/modules/audio/audio.routes.ts
import { FastifyInstance } from 'fastify'
import { prisma } from '../../config/prisma'
import { logger } from '../../utils/logger'
import { transcribirAudioConGroq } from '../ia/groq.service'
import { extraerEntidadesDeTexto } from '../ia/gemini.service'
import { resolverLote, resolverInsumo, resolverDepositoParaInsumo, resolverDepositoPrincipal, resolverCampanaActiva, validarStock } from '../ia/resolver.service'
import { obtenerCotizacionDolar } from '../cotizacion/cotizacion.service'
import { CategoriaGasto } from '@prisma/client'

export async function audioRoutes(app: FastifyInstance) {
  app.addContentTypeParser(/^audio\//, { parseAs: 'buffer' }, function (_req, body, done) {
    done(null, body)
  })

  const auth = { onRequest: [app.authenticate] }

  app.post('/procesar', auth, async (request, reply) => {
    const { usuarioId, organizacionId } = request.user as any
    const contentType = request.headers['content-type'] ?? ''

    if (!contentType.includes('audio/') && !contentType.includes('application/octet-stream')) {
      return reply.code(400).send({ error: 'Se esperaba un archivo de audio' })
    }

    const audioBuffer = request.body as Buffer
    if (!audioBuffer || audioBuffer.length === 0) {
      return reply.code(400).send({ error: 'Audio vacío' })
    }

    const mimeType = contentType.split(';')[0].trim() || 'audio/webm'
    logger.info(`Audio recibido: ${audioBuffer.length} bytes, tipo: ${mimeType}`)

    const audioRegistro = await prisma.audioRegistro.create({
      data: { usuarioId, organizacionId, urlAudio: 'browser-upload', estadoProceso: 'TRANSCRIBIENDO' },
    })

    try {
      logger.info(`[${audioRegistro.id}] Transcribiendo con Groq...`)
      const transcripcion = await transcribirAudioConGroq(audioBuffer, mimeType)

      await prisma.audioRegistro.update({
        where: { id: audioRegistro.id },
        data:  { transcripcion, estadoProceso: 'EXTRAYENDO' },
      })

      logger.info(`[${audioRegistro.id}] Extrayendo entidades con Gemini...`)
      const entidad = await extraerEntidadesDeTexto(transcripcion)

      await prisma.audioRegistro.update({
        where: { id: audioRegistro.id },
        data:  { entidadesJson: entidad as any },
      })

      if (entidad.tipo !== 'egreso_insumo' || entidad.confianza === 'baja') {
        await prisma.audioRegistro.update({ where: { id: audioRegistro.id }, data: { estadoProceso: 'VALIDANDO' } })
        return reply.send({ ok: false, requiereConfirmacion: true, transcripcion, mensaje: entidad.mensajeConfirmacion, tipo: entidad.tipo, datos: entidad.datos, advertencias: entidad.advertencias, audioId: audioRegistro.id })
      }

      const datos    = entidad.datos as any
      const lote     = datos.lote   ? await resolverLote(datos.lote, organizacionId)     : null
      const insumo   = datos.insumo ? await resolverInsumo(datos.insumo, organizacionId) : null
      const deposito = insumo ? await resolverDepositoParaInsumo(insumo.id, organizacionId) : await resolverDepositoPrincipal(organizacionId)

      if (!lote || !insumo || !deposito) {
        await prisma.audioRegistro.update({ where: { id: audioRegistro.id }, data: { estadoProceso: 'VALIDANDO' } })
        return reply.send({ ok: false, requiereConfirmacion: true, transcripcion, mensaje: entidad.mensajeConfirmacion, tipo: entidad.tipo, datos: entidad.datos, advertencias: [...entidad.advertencias, !lote ? `No se encontró el lote "${datos.lote}"` : '', !insumo ? `No se encontró el insumo "${datos.insumo}"` : ''].filter(Boolean), audioId: audioRegistro.id })
      }

      const { ok: stockOk, disponible } = await validarStock(insumo.id, deposito.id, datos.cantidad)
      if (!stockOk) {
        return reply.send({ ok: false, requiereConfirmacion: true, transcripcion, mensaje: `⚠️ Stock insuficiente de ${insumo.nombre}. Disponible: ${disponible} ${insumo.unidad.toLowerCase()}.`, tipo: entidad.tipo, datos: entidad.datos, advertencias: [`Stock insuficiente: disponible ${disponible}, requerido ${datos.cantidad}`], audioId: audioRegistro.id })
      }

      const stockActual = await prisma.stockActual.findUnique({ where: { insumoId_depositoId: { insumoId: insumo.id, depositoId: deposito.id } } })
      const campana     = await resolverCampanaActiva(lote.id)
      const { promedio: cotizacionDolar } = await obtenerCotizacionDolar()

      let precioUnitarioUsd = stockActual?.costoUsd ?? null
      if (!precioUnitarioUsd && stockActual?.costoArs) precioUnitarioUsd = stockActual.costoArs / cotizacionDolar
      const montoUsd = Math.round((precioUnitarioUsd ?? 0) * datos.cantidad * 100) / 100
      const montoArs = Math.round(montoUsd * cotizacionDolar * 100) / 100

      await prisma.$transaction(async (tx) => {
        const movimiento = await tx.movimientoStock.create({
          data: { tipo: 'EGRESO', cantidad: datos.cantidad, insumoId: insumo.id, depositoId: deposito.id, loteId: lote.id, campanaId: campana?.id, usuarioId, audioId: audioRegistro.id, observaciones: datos.laborRealizada || `Registro por voz: ${transcripcion.substring(0, 100)}`, fechaLabor: datos.fecha ? new Date(datos.fecha) : new Date(), precioUnitarioUsd: precioUnitarioUsd ?? undefined, cotizacionUsd: cotizacionDolar },
        })
        await tx.stockActual.upsert({ where: { insumoId_depositoId: { insumoId: insumo.id, depositoId: deposito.id } }, update: { cantidad: { decrement: datos.cantidad } }, create: { insumoId: insumo.id, depositoId: deposito.id, cantidad: -datos.cantidad } })
        if (campana) {
          await tx.costoLote.create({ data: { campanaId: campana.id, movimientoId: movimiento.id, categoriaGasto: mapearCategoria(insumo.categoria), descripcion: `${datos.laborRealizada || 'Registro por voz'} — ${datos.cantidad} ${insumo.unidad.toLowerCase()} de ${insumo.nombre}`, montoUsd, montoArs } })
        }
        await tx.audioRegistro.update({ where: { id: audioRegistro.id }, data: { estadoProceso: 'COMPLETADO', procesadoEn: new Date() } })
      })

      return reply.send({ ok: true, transcripcion, mensaje: `✅ Registrado: ${datos.cantidad} ${insumo.unidad.toLowerCase()} de ${insumo.nombre} en ${lote.nombre}.\n📦 Stock restante: ${disponible - datos.cantidad} ${insumo.unidad.toLowerCase()}`, datos: { insumo: insumo.nombre, cantidad: datos.cantidad, unidad: insumo.unidad, lote: lote.nombre }, audioId: audioRegistro.id })

    } catch (error) {
      logger.error('Error procesando audio del navegador:', error)
      await prisma.audioRegistro.update({ where: { id: audioRegistro.id }, data: { estadoProceso: 'ERROR', errorMensaje: String(error) } }).catch(() => {})
      const esQuota = String(error).includes('429') || String(error).includes('quota')
      return reply.code(esQuota ? 429 : 500).send({ error: esQuota ? 'El servicio de IA está temporalmente saturado. Esperá unos minutos e intentá de nuevo.' : 'No se pudo procesar el audio. Intentá de nuevo.' })
    }
  })

  // ── POST /api/audio/confirmar — el usuario revisó y confirma un
  // registro que había quedado pendiente (baja confianza, ingreso,
  // lote/insumo no resuelto automáticamente, etc.) ─────────────────
  app.post('/confirmar', auth, async (request, reply) => {
    const { usuarioId, organizacionId } = request.user as any
    const { audioId } = request.body as { audioId?: string }

    if (!audioId) {
      return reply.code(400).send({ error: 'Falta el audioId a confirmar' })
    }

    const audioRegistro = await prisma.audioRegistro.findFirst({
      where: { id: audioId, organizacionId },
    })

    if (!audioRegistro || !audioRegistro.entidadesJson) {
      return reply.code(404).send({ error: 'No se encontró el registro de audio a confirmar' })
    }

    if (audioRegistro.estadoProceso === 'COMPLETADO') {
      return reply.code(400).send({ error: 'Este registro ya fue confirmado anteriormente' })
    }

    const entidad = audioRegistro.entidadesJson as any
    const datos   = entidad.datos ?? {}
    const esIngreso = entidad.tipo === 'ingreso_compra'

    const insumo = datos.insumo ? await resolverInsumo(datos.insumo, organizacionId) : null
    if (!insumo) {
      return reply.code(400).send({ error: `No se encontró el insumo "${datos.insumo}". Registralo manualmente desde el dashboard.` })
    }
    if (!datos.cantidad || datos.cantidad <= 0) {
      return reply.code(400).send({ error: 'No se pudo determinar la cantidad. Registrá el movimiento manualmente.' })
    }

    const deposito = (await resolverDepositoParaInsumo(insumo.id, organizacionId)) ?? await resolverDepositoPrincipal(organizacionId)
    if (!deposito) {
      return reply.code(400).send({ error: 'No se encontró un depósito disponible para este insumo.' })
    }

    try {
      // ── Caso INGRESO ─────────────────────────────────────────
      if (esIngreso) {
        await prisma.$transaction(async (tx) => {
          await tx.movimientoStock.create({
            data: {
              tipo: 'INGRESO', cantidad: datos.cantidad,
              insumoId: insumo.id, depositoId: deposito.id,
              usuarioId, audioId: audioRegistro.id,
              observaciones: datos.laborRealizada || `Registro por voz: ${audioRegistro.transcripcion?.substring(0, 100)}`,
            },
          })
          await tx.stockActual.upsert({
            where:  { insumoId_depositoId: { insumoId: insumo.id, depositoId: deposito.id } },
            update: { cantidad: { increment: datos.cantidad } },
            create: { insumoId: insumo.id, depositoId: deposito.id, cantidad: datos.cantidad },
          })
          await tx.audioRegistro.update({
            where: { id: audioRegistro.id },
            data:  { estadoProceso: 'COMPLETADO', procesadoEn: new Date() },
          })
        })

        return reply.send({
          ok: true,
          mensaje: `✅ Ingreso registrado: ${datos.cantidad} ${insumo.unidad.toLowerCase()} de ${insumo.nombre} en ${deposito.nombre}`,
        })
      }

      // ── Caso EGRESO ──────────────────────────────────────────
      const lote = datos.lote ? await resolverLote(datos.lote, organizacionId) : null
      if (!lote) {
        return reply.code(400).send({ error: `No se encontró el lote "${datos.lote}". Registrá el egreso manualmente desde el dashboard.` })
      }

      const { ok: stockOk, disponible } = await validarStock(insumo.id, deposito.id, datos.cantidad)
      if (!stockOk) {
        return reply.code(400).send({ error: `Stock insuficiente de ${insumo.nombre}. Disponible: ${disponible} ${insumo.unidad.toLowerCase()}.` })
      }

      const stockActual = await prisma.stockActual.findUnique({
        where: { insumoId_depositoId: { insumoId: insumo.id, depositoId: deposito.id } },
      })
      const campana = await resolverCampanaActiva(lote.id)
      const { promedio: cotizacionDolar } = await obtenerCotizacionDolar()

      let precioUnitarioUsd = stockActual?.costoUsd ?? null
      if (!precioUnitarioUsd && stockActual?.costoArs) precioUnitarioUsd = stockActual.costoArs / cotizacionDolar
      const montoUsd = Math.round((precioUnitarioUsd ?? 0) * datos.cantidad * 100) / 100
      const montoArs = Math.round(montoUsd * cotizacionDolar * 100) / 100

      await prisma.$transaction(async (tx) => {
        const movimiento = await tx.movimientoStock.create({
          data: {
            tipo: 'EGRESO', cantidad: datos.cantidad,
            insumoId: insumo.id, depositoId: deposito.id, loteId: lote.id,
            campanaId: campana?.id, usuarioId, audioId: audioRegistro.id,
            observaciones: datos.laborRealizada || `Registro por voz: ${audioRegistro.transcripcion?.substring(0, 100)}`,
            fechaLabor: datos.fecha ? new Date(datos.fecha) : new Date(),
            precioUnitarioUsd: precioUnitarioUsd ?? undefined,
            cotizacionUsd: cotizacionDolar,
          },
        })
        await tx.stockActual.upsert({
          where:  { insumoId_depositoId: { insumoId: insumo.id, depositoId: deposito.id } },
          update: { cantidad: { decrement: datos.cantidad } },
          create: { insumoId: insumo.id, depositoId: deposito.id, cantidad: -datos.cantidad },
        })
        if (campana) {
          await tx.costoLote.create({
            data: {
              campanaId: campana.id, movimientoId: movimiento.id,
              categoriaGasto: mapearCategoria(insumo.categoria),
              descripcion: `${datos.laborRealizada || 'Registro por voz'} — ${datos.cantidad} ${insumo.unidad.toLowerCase()} de ${insumo.nombre}`,
              montoUsd, montoArs,
            },
          })
        }
        await tx.audioRegistro.update({
          where: { id: audioRegistro.id },
          data:  { estadoProceso: 'COMPLETADO', procesadoEn: new Date() },
        })
      })

      return reply.send({
        ok: true,
        mensaje: `✅ Registrado: ${datos.cantidad} ${insumo.unidad.toLowerCase()} de ${insumo.nombre} en ${lote.nombre}.\n📦 Stock restante: ${disponible - datos.cantidad} ${insumo.unidad.toLowerCase()}`,
      })

    } catch (error) {
      logger.error('Error confirmando registro de audio:', error)
      return reply.code(500).send({ error: 'No se pudo confirmar el registro. Intentá de nuevo.' })
    }
  })
}

function mapearCategoria(categoriaInsumo: string): CategoriaGasto {
  const mapa: Record<string, CategoriaGasto> = { 'COMBUSTIBLE': 'COMBUSTIBLE', 'AGROQUIMICO_HERBICIDA': 'PROTECCION_CULTIVO', 'AGROQUIMICO_INSECTICIDA': 'PROTECCION_CULTIVO', 'AGROQUIMICO_FUNGICIDA': 'PROTECCION_CULTIVO', 'FERTILIZANTE': 'FERTILIZACION', 'SEMILLA': 'SEMILLA' }
  return mapa[categoriaInsumo] ?? 'OTRO'
}