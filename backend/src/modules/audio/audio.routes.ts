// backend/src/modules/audio/audio.routes.ts
//
// MODIFICADO: /procesar y /confirmar ahora bifurcan por tipo de
// entidad (insumo / grano / hacienda) en vez de asumir siempre
// insumos. La lógica de insumo se mantiene igual que antes; las
// ramas de grano y hacienda son nuevas y delegan la transacción de
// stock a granos.service.ts / hacienda.service.ts para no duplicar
// la validación que ya existe en esas rutas.

import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { prisma } from '../../config/prisma'
import { logger } from '../../utils/logger'
import { transcribirAudioConGroq } from '../ia/groq.service'
import { extraerEntidadesDeTexto } from '../ia/gemini.service'
import {
  resolverLote, resolverInsumo, resolverDepositoParaInsumo, resolverDepositoPrincipal,
  resolverCampanaActiva, validarStock,
  mapearCultivo, mapearCategoriaHacienda, resolverDepositoParaGrano,
} from '../ia/resolver.service'
import { obtenerCotizacionDolar } from '../cotizacion/cotizacion.service'
import { CategoriaGasto, TipoCultivo, CategoriaHacienda, TipoMovimientoGrano, TipoMovimientoHacienda } from '@prisma/client'
import { requiereRol, ROLES_TODOS_MENOS_CONTABLE, ROLES_GESTION_FINANCIERA } from '../../utils/permisos'
import { registrarMovimientoGrano } from '../granos/granos.service'
import { registrarMovimientoHacienda } from '../hacienda/hacienda.service'
import { ErrorNegocio } from '../../utils/errores'

export async function audioRoutes(app: FastifyInstance) {
  app.addContentTypeParser(/^audio\//, { parseAs: 'buffer' }, function (_req, body, done) {
    done(null, body)
  })

  // Grabar/confirmar por voz: todos menos CONTABLE (que es de
  // solo lectura de reportes, no opera en el campo).
  const auth = { onRequest: [app.authenticate, requiereRol(...ROLES_TODOS_MENOS_CONTABLE)] }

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

      logger.info(`[${audioRegistro.id}] Extrayendo entidades con Groq...`)
      const entidad = await extraerEntidadesDeTexto(transcripcion)

      await prisma.audioRegistro.update({
        where: { id: audioRegistro.id },
        data:  { entidadesJson: entidad as any },
      })

      await prisma.audioRegistro.update({ where: { id: audioRegistro.id }, data: { estadoProceso: 'VALIDANDO' } })

      // ── Dispatch por tipo de entidad ──────────────────────────
      if (entidad.tipo === 'movimiento_grano') {
        return await manejarGrano(reply, audioRegistro, entidad, organizacionId, usuarioId)
      }
      if (entidad.tipo === 'movimiento_hacienda') {
        return await manejarHacienda(reply, audioRegistro, entidad, organizacionId, usuarioId)
      }

      // -- A partir de acá, camino original de insumos (egreso_insumo) --
      const datosBase = (entidad.datos as any) ?? {}
      const tipoSugerido: 'ingreso' | 'egreso' = entidad.tipo === 'ingreso_compra' ? 'ingreso' : 'egreso'

      // -- Rama 1: no es un egreso claro, o confianza baja -----------
      if (entidad.tipo !== 'egreso_insumo' || entidad.confianza === 'baja') {
        const insumoSug   = datosBase.insumo ? await resolverInsumo(datosBase.insumo, organizacionId).catch(() => null) : null
        const loteSug     = datosBase.lote   ? await resolverLote(datosBase.lote, organizacionId).catch(() => null) : null
        const depositoSug = insumoSug ? await resolverDepositoParaInsumo(insumoSug.id, organizacionId).catch(() => null) : null

        return reply.send({
          ok: false, requiereConfirmacion: true, transcripcion,
          mensaje: entidad.mensajeConfirmacion, tipo: entidad.tipo, datos: entidad.datos,
          advertencias: entidad.advertencias, audioId: audioRegistro.id,
          entidadTipo: 'insumo',
          tipoSugerido,
          insumoIdSugerido:   insumoSug?.id ?? null,
          loteIdSugerido:     loteSug?.id ?? null,
          depositoIdSugerido: depositoSug?.id ?? null,
          cantidadSugerida:   datosBase.cantidad ?? null,
        })
      }

      const datos    = entidad.datos as any
      const lote     = datos.lote   ? await resolverLote(datos.lote, organizacionId)     : null
      const insumo   = datos.insumo ? await resolverInsumo(datos.insumo, organizacionId) : null
      const deposito = insumo ? await resolverDepositoParaInsumo(insumo.id, organizacionId) : await resolverDepositoPrincipal(organizacionId)

      // -- Rama 2: no se pudo resolver lote/insumo/deposito ----------
      if (!lote || !insumo || !deposito) {
        return reply.send({
          ok: false, requiereConfirmacion: true, transcripcion,
          mensaje: entidad.mensajeConfirmacion, tipo: entidad.tipo, datos: entidad.datos,
          advertencias: [...entidad.advertencias, !lote ? `No se encontró el lote "${datos.lote}"` : '', !insumo ? `No se encontró el insumo "${datos.insumo}"` : ''].filter(Boolean),
          audioId: audioRegistro.id,
          entidadTipo: 'insumo',
          tipoSugerido: 'egreso',
          insumoIdSugerido:   insumo?.id ?? null,
          loteIdSugerido:     lote?.id ?? null,
          depositoIdSugerido: deposito?.id ?? null,
          cantidadSugerida:   datos.cantidad ?? null,
        })
      }

      const { ok: stockOk, disponible } = await validarStock(insumo.id, deposito.id, datos.cantidad)

      // -- Rama 3: stock insuficiente ------------------------------
      if (!stockOk) {
        return reply.send({
          ok: false, requiereConfirmacion: true, transcripcion,
          mensaje: `⚠️ Stock insuficiente de ${insumo.nombre}. Disponible: ${disponible} ${insumo.unidad.toLowerCase()}.`,
          tipo: entidad.tipo, datos: entidad.datos,
          advertencias: [`Stock insuficiente: disponible ${disponible}, requerido ${datos.cantidad}`],
          audioId: audioRegistro.id,
          entidadTipo: 'insumo',
          tipoSugerido: 'egreso',
          insumoIdSugerido:   insumo.id,
          loteIdSugerido:     lote.id,
          depositoIdSugerido: deposito.id,
          cantidadSugerida:   datos.cantidad ?? null,
        })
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

  // -- POST /api/audio/confirmar -- el usuario reviso/corrigio los
  // datos en el formulario editable y confirma el registro final.
  // Ya no reinterpreta el texto: usa directamente los IDs/enums elegidos. --
  const confirmarSchema = z.discriminatedUnion('entidadTipo', [
    z.object({
      entidadTipo:   z.literal('insumo'),
      audioId:       z.string(),
      tipo:          z.enum(['ingreso', 'egreso']),
      insumoId:      z.string(),
      depositoId:    z.string(),
      loteId:        z.string().optional(),
      cantidad:      z.number().positive(),
      observaciones: z.string().optional(),
      precioUsd:     z.number().positive().optional(),
      precioArs:     z.number().positive().optional(),
    }),
    z.object({
      entidadTipo:    z.literal('grano'),
      audioId:        z.string(),
      cultivo:        z.nativeEnum(TipoCultivo),
      depositoId:     z.string(),
      tipoMovimiento: z.nativeEnum(TipoMovimientoGrano),
      toneladas:      z.number().positive(),
      humedad:        z.number().min(0).max(100).optional(),
      documento:      z.string().optional(),
      observaciones:  z.string().optional(),
      precioTon:      z.number().positive().optional(),
      moneda:         z.enum(['ARS', 'USD']).optional(),
    }),
    z.object({
      entidadTipo:    z.literal('hacienda'),
      audioId:        z.string(),
      categoria:      z.nativeEnum(CategoriaHacienda),
      tipoMovimiento: z.nativeEnum(TipoMovimientoHacienda),
      cantidad:       z.number().int().positive(),
      pesoPromedioKg: z.number().positive().optional(),
      documento:      z.string().optional(),
      observaciones:  z.string().optional(),
    }),
  ])

  app.post('/confirmar', auth, async (request, reply) => {
    const { usuarioId, organizacionId, rol } = request.user as any

    const body = confirmarSchema.safeParse(request.body)
    if (!body.success) {
      return reply.code(400).send({ error: 'Datos inválidos', detalle: body.error.flatten() })
    }

    const audioRegistro = await prisma.audioRegistro.findFirst({ where: { id: body.data.audioId, organizacionId } })
    if (!audioRegistro) return reply.code(404).send({ error: 'No se encontró el registro de audio a confirmar' })
    if (audioRegistro.estadoProceso === 'COMPLETADO') return reply.code(400).send({ error: 'Este registro ya fue confirmado anteriormente' })

    // ── Grano ────────────────────────────────────────────────────
    if (body.data.entidadTipo === 'grano') {
      const { cultivo, depositoId, tipoMovimiento, toneladas, humedad, documento, observaciones, precioTon, moneda } = body.data

      if (tipoMovimiento === 'SALIDA_VENTA' && precioTon !== undefined && !ROLES_GESTION_FINANCIERA.includes(rol)) {
        return reply.code(403).send({ error: 'No tenés permisos para cargar el precio de venta. Guardalo sin precio; un agrónomo o el admin lo puede completar después.' })
      }
      if (tipoMovimiento === 'SALIDA_VENTA' && precioTon === undefined) {
        return reply.code(400).send({ error: 'Falta el precio por tonelada para confirmar la venta.' })
      }

      try {
        const { mensaje } = await registrarMovimientoGrano({
          organizacionId, usuarioId, cultivo, depositoId, tipo: tipoMovimiento, toneladas,
          humedad, documento, observaciones, audioId: audioRegistro.id,
          venta: tipoMovimiento === 'SALIDA_VENTA' && precioTon !== undefined ? { precioTon, moneda: moneda ?? 'USD' } : undefined,
        })
        await prisma.audioRegistro.update({ where: { id: audioRegistro.id }, data: { estadoProceso: 'COMPLETADO', procesadoEn: new Date() } })
        return reply.send({ ok: true, mensaje })
      } catch (err) {
        if (err instanceof ErrorNegocio) return reply.code(err.statusCode).send({ error: err.message })
        throw err
      }
    }

    // ── Hacienda ─────────────────────────────────────────────────
    if (body.data.entidadTipo === 'hacienda') {
      const { categoria, tipoMovimiento, cantidad, pesoPromedioKg, documento, observaciones } = body.data

      try {
        const { mensaje } = await registrarMovimientoHacienda({
          organizacionId, usuarioId, categoria, tipo: tipoMovimiento, cantidad,
          pesoPromedioKg, documento, observaciones, audioId: audioRegistro.id,
        })
        await prisma.audioRegistro.update({ where: { id: audioRegistro.id }, data: { estadoProceso: 'COMPLETADO', procesadoEn: new Date() } })
        return reply.send({ ok: true, mensaje })
      } catch (err) {
        if (err instanceof ErrorNegocio) return reply.code(err.statusCode).send({ error: err.message })
        throw err
      }
    }

    // ── Insumo (comportamiento original) ──────────────────────────
    const { tipo, insumoId, depositoId, loteId, cantidad, observaciones, precioUsd, precioArs } = body.data

    if (tipo === 'ingreso' && (precioUsd !== undefined || precioArs !== undefined) && !ROLES_GESTION_FINANCIERA.includes(rol)) {
      return reply.code(403).send({ error: 'No tenés permisos para cargar el precio del ingreso. Guardalo sin precio; un agrónomo o el admin lo puede completar después.' })
    }

    const insumo = await prisma.insumo.findFirst({ where: { id: insumoId, organizacionId } })
    if (!insumo) return reply.code(400).send({ error: 'El insumo seleccionado no es válido' })

    const deposito = await prisma.deposito.findFirst({ where: { id: depositoId, organizacionId } })
    if (!deposito) return reply.code(400).send({ error: 'El depósito seleccionado no es válido' })

    let lote = null
    if (loteId) {
      lote = await prisma.lote.findFirst({ where: { id: loteId, campo: { organizacionId } } })
      if (!lote) return reply.code(400).send({ error: 'El lote seleccionado no es válido' })
    }

    try {
      // -- INGRESO --------------------------------------------------
      if (tipo === 'ingreso') {
        await prisma.$transaction(async (tx) => {
          await tx.movimientoStock.create({
            data: {
              tipo: 'INGRESO', cantidad,
              insumoId, depositoId, loteId: lote?.id, usuarioId, audioId: audioRegistro.id,
              observaciones: observaciones || 'Registro por voz — confirmado manualmente',
              precioUnitarioUsd: precioUsd,
              precioUnitarioArs: precioArs,
            },
          })
          await tx.stockActual.upsert({
            where:  { insumoId_depositoId: { insumoId, depositoId } },
            update: {
              cantidad: { increment: cantidad },
              ...(precioUsd !== undefined && { costoUsd: precioUsd }),
              ...(precioArs !== undefined && { costoArs: precioArs }),
            },
            create: { insumoId, depositoId, cantidad, costoUsd: precioUsd, costoArs: precioArs },
          })
          await tx.audioRegistro.update({ where: { id: audioRegistro.id }, data: { estadoProceso: 'COMPLETADO', procesadoEn: new Date() } })
        })

        const detallePrecio = precioUsd ? ` a USD ${precioUsd}/${insumo.unidad.toLowerCase()}` : precioArs ? ` a ARS ${precioArs}/${insumo.unidad.toLowerCase()}` : ''
        return reply.send({ ok: true, mensaje: `✅ Ingreso registrado: ${cantidad} ${insumo.unidad.toLowerCase()} de ${insumo.nombre} en ${deposito.nombre}${detallePrecio}` })
      }

      // -- EGRESO -----------------------------------------------------
      const stockActual = await prisma.stockActual.findUnique({ where: { insumoId_depositoId: { insumoId, depositoId } } })
      const disponible  = stockActual?.cantidad ?? 0
      if (disponible < cantidad) {
        return reply.code(400).send({ error: `Stock insuficiente de ${insumo.nombre}. Disponible: ${disponible} ${insumo.unidad.toLowerCase()}.` })
      }

      const campana = lote ? await resolverCampanaActiva(lote.id) : null
      const { promedio: cotizacionDolar } = await obtenerCotizacionDolar()
      let precioUnitarioUsd = stockActual?.costoUsd ?? null
      if (!precioUnitarioUsd && stockActual?.costoArs) precioUnitarioUsd = stockActual.costoArs / cotizacionDolar
      const montoUsd = Math.round((precioUnitarioUsd ?? 0) * cantidad * 100) / 100
      const montoArs = Math.round(montoUsd * cotizacionDolar * 100) / 100

      await prisma.$transaction(async (tx) => {
        const movimiento = await tx.movimientoStock.create({
          data: {
            tipo: 'EGRESO', cantidad,
            insumoId, depositoId, loteId: lote?.id,
            campanaId: campana?.id, usuarioId, audioId: audioRegistro.id,
            observaciones: observaciones || 'Registro por voz — confirmado manualmente',
            fechaLabor: new Date(),
            precioUnitarioUsd: precioUnitarioUsd ?? undefined,
            cotizacionUsd: cotizacionDolar,
          },
        })
        await tx.stockActual.update({
          where: { insumoId_depositoId: { insumoId, depositoId } },
          data:  { cantidad: { decrement: cantidad } },
        })
        if (campana) {
          await tx.costoLote.create({
            data: {
              campanaId: campana.id, movimientoId: movimiento.id,
              categoriaGasto: mapearCategoria(insumo.categoria),
              descripcion: observaciones || `Registro por voz — ${cantidad} ${insumo.unidad.toLowerCase()} de ${insumo.nombre}`,
              montoUsd, montoArs,
            },
          })
        }
        await tx.audioRegistro.update({ where: { id: audioRegistro.id }, data: { estadoProceso: 'COMPLETADO', procesadoEn: new Date() } })
      })

      const mensajeLote = lote ? ` en ${lote.nombre}` : ''
      return reply.send({ ok: true, mensaje: `✅ Registrado: ${cantidad} ${insumo.unidad.toLowerCase()} de ${insumo.nombre}${mensajeLote}.\n📦 Stock restante: ${disponible - cantidad} ${insumo.unidad.toLowerCase()}` })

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

// ─────────────────────────────────────────────
// NUEVO — dispatch de /procesar para granos y hacienda
// ─────────────────────────────────────────────

async function manejarGrano(reply: any, audioRegistro: { id: string }, entidad: any, organizacionId: string, usuarioId: string) {
  const datos = (entidad.datos as any) ?? {}
  const cultivo = mapearCultivo(datos.cultivo)
  const tipoMovimiento = datos.tipoMovimiento as TipoMovimientoGrano | undefined
  const deposito = cultivo ? await resolverDepositoParaGrano(cultivo, organizacionId).catch(() => null) : null

  const faltantes: string[] = []
  if (!cultivo) faltantes.push(`No se reconoció el cultivo "${datos.cultivo ?? ''}"`)
  if (!tipoMovimiento) faltantes.push('No quedó claro si fue cosecha, venta o consumo')
  if (!datos.toneladas) faltantes.push('Falta la cantidad de toneladas')

  const base = {
    transcripcion: entidad.transcripcion,
    tipo: entidad.tipo,
    datos: entidad.datos,
    audioId: audioRegistro.id,
    entidadTipo: 'grano' as const,
    cultivoSugerido: cultivo,
    depositoIdSugerido: deposito?.id ?? null,
    tipoMovimientoSugerido: tipoMovimiento ?? null,
    toneladasSugeridas: datos.toneladas ?? null,
    precioTonSugerido: datos.precioTon ?? null,
    monedaSugerida: datos.moneda ?? null,
  }

  const listo = cultivo && tipoMovimiento && datos.toneladas && deposito && entidad.confianza === 'alta'

  // La venta siempre pasa por el formulario (necesita precio, que
  // no se auto-completa aunque el resto esté clarísimo).
  if (!listo || tipoMovimiento === 'SALIDA_VENTA') {
    return reply.send({
      ok: false, requiereConfirmacion: true,
      mensaje: tipoMovimiento === 'SALIDA_VENTA' && listo
        ? `${entidad.mensajeConfirmacion} ¿A qué precio por tonelada?`
        : entidad.mensajeConfirmacion,
      advertencias: [...entidad.advertencias, ...faltantes],
      ...base,
    })
  }

  try {
    const { mensaje } = await registrarMovimientoGrano({
      organizacionId,
      usuarioId,
      cultivo: cultivo!,
      depositoId: deposito!.id,
      tipo: tipoMovimiento!,
      toneladas: datos.toneladas,
      humedad: datos.humedad,
      documento: datos.documento,
      observaciones: datos.observaciones,
      audioId: audioRegistro.id,
      fechaLabor: datos.fecha ? new Date(datos.fecha) : new Date(),
    })
    await prisma.audioRegistro.update({ where: { id: audioRegistro.id }, data: { estadoProceso: 'COMPLETADO', procesadoEn: new Date() } })
    return reply.send({ ok: true, transcripcion: entidad.transcripcion, mensaje, audioId: audioRegistro.id })
  } catch (err) {
    if (err instanceof ErrorNegocio) {
      return reply.send({ ok: false, requiereConfirmacion: true, mensaje: err.message, advertencias: [err.message], ...base })
    }
    throw err
  }
}

async function manejarHacienda(reply: any, audioRegistro: { id: string }, entidad: any, organizacionId: string, usuarioId: string) {
  const datos = (entidad.datos as any) ?? {}
  const categoria = mapearCategoriaHacienda(datos.categoria)
  const tipoMovimiento = datos.tipoMovimiento as TipoMovimientoHacienda | undefined

  const faltantes: string[] = []
  if (!categoria) faltantes.push(`No se reconoció la categoría "${datos.categoria ?? ''}"`)
  if (!tipoMovimiento) faltantes.push('No quedó claro qué tipo de movimiento fue (nacimiento, compra, venta, consumo, muerte)')
  if (!datos.cantidad) faltantes.push('Falta la cantidad de cabezas')

  const base = {
    transcripcion: entidad.transcripcion,
    tipo: entidad.tipo,
    datos: entidad.datos,
    audioId: audioRegistro.id,
    entidadTipo: 'hacienda' as const,
    categoriaSugerida: categoria,
    tipoMovimientoSugerido: tipoMovimiento ?? null,
    cantidadSugerida: datos.cantidad ?? null,
  }

  const listo = categoria && tipoMovimiento && datos.cantidad && entidad.confianza === 'alta'

  if (!listo) {
    return reply.send({
      ok: false, requiereConfirmacion: true,
      mensaje: entidad.mensajeConfirmacion,
      advertencias: [...entidad.advertencias, ...faltantes],
      ...base,
    })
  }

  try {
    const { mensaje } = await registrarMovimientoHacienda({
      organizacionId,
      usuarioId,
      categoria: categoria!,
      tipo: tipoMovimiento!,
      cantidad: datos.cantidad,
      pesoPromedioKg: datos.pesoPromedioKg,
      documento: datos.documento,
      observaciones: datos.observaciones,
      audioId: audioRegistro.id,
      fechaLabor: datos.fecha ? new Date(datos.fecha) : new Date(),
    })
    await prisma.audioRegistro.update({ where: { id: audioRegistro.id }, data: { estadoProceso: 'COMPLETADO', procesadoEn: new Date() } })
    return reply.send({ ok: true, transcripcion: entidad.transcripcion, mensaje, audioId: audioRegistro.id })
  } catch (err) {
    if (err instanceof ErrorNegocio) {
      return reply.send({ ok: false, requiereConfirmacion: true, mensaje: err.message, advertencias: [err.message], ...base })
    }
    throw err
  }
}
