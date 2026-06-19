import { Worker, Job } from 'bullmq'
import { redis } from '../../config/redis'
import { prisma } from '../../config/prisma'
import { logger } from '../../utils/logger'
import { AudioJob } from '../whatsapp/whatsapp.types'
import { descargarAudio, enviarMensaje, Mensajes } from '../whatsapp/whatsapp.service'
import { transcribirAudio } from './whisper.service'
import { extraerEntidades } from './claude.service'
import {
  resolverLote,
  resolverInsumo,
  resolverDepositoPrincipal,
  resolverCampanaActiva,
  validarStock,
} from './resolver.service'
import { DatosEgreso } from './prompts'
import { obtenerCotizacionDolar } from '../cotizacion/cotizacion.service'

export function iniciarWorker() {
  const worker = new Worker<AudioJob>(
    'audio-processing',
    async (job: Job<AudioJob>) => procesarAudio(job.data),
    {
      connection:  redis,
      concurrency: 3,   // Procesar hasta 3 audios en paralelo
    }
  )

  worker.on('completed', (job) => {
    logger.info(`✅ Job completado: ${job.id}`)
  })

  worker.on('failed', (job, err) => {
    logger.error(`❌ Job fallido: ${job?.id}`, err)
  })

  logger.info('🎙️  Worker de audio iniciado')
  return worker
}

// ── Flujo completo de procesamiento ──────────────────────────────
async function procesarAudio(job: AudioJob) {
  const { audioId, mediaId, telefono, usuarioId, organizacionId } = job

  try {
    // PASO 1 — Descargar el audio desde Meta
    logger.info(`[${audioId}] Descargando audio...`)
    await actualizarEstado(audioId, 'TRANSCRIBIENDO')

    const audioBuffer = await descargarAudio(mediaId)

    // PASO 2 — Transcribir con Whisper
    logger.info(`[${audioId}] Transcribiendo con Whisper...`)
    const transcripcion = await transcribirAudio(audioBuffer)

    await prisma.audioRegistro.update({
      where: { id: audioId },
      data:  { transcripcion },
    })

    // PASO 3 — Extraer entidades con Claude
    logger.info(`[${audioId}] Extrayendo entidades con Claude...`)
    await actualizarEstado(audioId, 'EXTRAYENDO')

    const entidad = await extraerEntidades(transcripcion)

    await prisma.audioRegistro.update({
      where: { id: audioId },
      data:  { entidadesJson: entidad as any },
    })

    // PASO 4 — Procesar según el tipo detectado
    if (entidad.tipo === 'egreso_insumo' && entidad.confianza !== 'baja') {
      await procesarEgreso(entidad.datos as DatosEgreso, audioId, usuarioId, organizacionId, telefono)
      return
    }

    if (entidad.tipo === 'consulta') {
      await enviarMensaje(telefono, entidad.mensajeConfirmacion)
      await actualizarEstado(audioId, 'COMPLETADO')
      return
    }

    // Confianza baja o tipo desconocido — pedir confirmación al productor
    await actualizarEstado(audioId, 'VALIDANDO')
    await enviarMensaje(telefono, entidad.mensajeConfirmacion)

  } catch (error) {
    logger.error(`[${audioId}] Error procesando audio:`, error)

    await prisma.audioRegistro.update({
      where: { id: audioId },
      data: {
        estadoProceso: 'ERROR',
        errorMensaje:  error instanceof Error ? error.message : 'Error desconocido',
      },
    })

    await enviarMensaje(telefono, Mensajes.error)
    throw error // Re-lanzar para que BullMQ reintente
  }
}

// ── Registrar un egreso de insumo ─────────────────────────────────
async function procesarEgreso(
  datos:          DatosEgreso,
  audioId:        string,
  usuarioId:      string,
  organizacionId: string,
  telefono:       string
) {
  // Resolver lote
  const lote = await resolverLote(datos.lote, organizacionId)
  if (!lote) {
    await enviarMensaje(
      telefono,
      `❓ No encontré el lote *"${datos.lote}"*. ¿Cómo se llama exactamente?`
    )
    await actualizarEstado(audioId, 'VALIDANDO')
    return
  }

  // Resolver insumo
  const insumo = await resolverInsumo(datos.insumo, organizacionId)
  if (!insumo) {
    await enviarMensaje(
      telefono,
      `❓ No encontré el insumo *"${datos.insumo}"* en el sistema. ¿Lo registraste antes?`
    )
    await actualizarEstado(audioId, 'VALIDANDO')
    return
  }

  // Resolver depósito
  const deposito = await resolverDepositoPrincipal(organizacionId)
  if (!deposito) {
    await enviarMensaje(telefono, '❌ No hay depósitos configurados. Contactá al administrador.')
    await actualizarEstado(audioId, 'ERROR')
    return
  }

  // Verificar stock disponible
  const { ok, disponible } = await validarStock(insumo.id, deposito.id, datos.cantidad)
  if (!ok) {
    await enviarMensaje(
      telefono,
      `⚠️ Stock insuficiente de *${insumo.nombre}*. Disponible: ${disponible} ${insumo.unidad.toLowerCase()}. ¿Querés registrarlo igual?`
    )
    await actualizarEstado(audioId, 'VALIDANDO')
    return
  }

  // Campaña activa del lote
  const campana = await resolverCampanaActiva(lote.id)

  // Buscar el último precio de compra registrado para este insumo en este depósito
  const stockActual = await prisma.stockActual.findUnique({
    where: { insumoId_depositoId: { insumoId: insumo.id, depositoId: deposito.id } },
  })

  // Cotización del dólar del día (cacheada 5 min en Redis)
  const { promedio: cotizacionDolar } = await obtenerCotizacionDolar()

  // Costo del movimiento: precio unitario (USD si está cargado, sino convertimos ARS) × cantidad
  let precioUnitarioUsd = stockActual?.costoUsd ?? null
  if (!precioUnitarioUsd && stockActual?.costoArs) {
    precioUnitarioUsd = stockActual.costoArs / cotizacionDolar
  }
  // Si nunca se cargó precio de compra para este insumo, el costo queda en 0
  // y se loguea la advertencia — no podemos inventar un precio.
  if (!precioUnitarioUsd) {
    logger.warn(`Sin precio de compra registrado para ${insumo.nombre} — costo imputado en USD 0`)
  }

  const montoUsd = Math.round((precioUnitarioUsd ?? 0) * datos.cantidad * 100) / 100
  const montoArs = Math.round(montoUsd * cotizacionDolar * 100) / 100

  // Registrar todo en una transacción de DB
  await prisma.$transaction(async (tx) => {
    // 1. Movimiento de stock
    const movimiento = await tx.movimientoStock.create({
      data: {
        tipo:               'EGRESO',
        cantidad:           datos.cantidad,
        insumoId:           insumo.id,
        depositoId:         deposito.id,
        loteId:             lote.id,
        campanaId:          campana?.id,
        usuarioId,
        audioId,
        observaciones:      datos.laborRealizada,
        fechaLabor:         datos.fecha ? new Date(datos.fecha) : new Date(),
        precioUnitarioUsd:  precioUnitarioUsd ?? undefined,
        cotizacionUsd:      cotizacionDolar,
      },
    })

    // 2. Actualizar stock actual
    await tx.stockActual.upsert({
      where: { insumoId_depositoId: { insumoId: insumo.id, depositoId: deposito.id } },
      update: { cantidad: { decrement: datos.cantidad } },
      create: {
        insumoId:   insumo.id,
        depositoId: deposito.id,
        cantidad:   -datos.cantidad,    // Negativo = deuda de carga
      },
    })

    // 3. Costo al lote (si hay campaña activa)
    if (campana) {
      await tx.costoLote.create({
        data: {
          campanaId:      campana.id,
          movimientoId:   movimiento.id,
          categoriaGasto: mapearCategoria(insumo.categoria),
          descripcion:    `${datos.laborRealizada} — ${datos.cantidad} ${insumo.unidad.toLowerCase()} de ${insumo.nombre}`,
          montoUsd,
          montoArs,
        },
      })
    }

    // 4. Marcar audio como completado
    await tx.audioRegistro.update({
      where: { id: audioId },
      data:  { estadoProceso: 'COMPLETADO', procesadoEn: new Date() },
    })
  })

  // Confirmar al productor
  const stockRestante = disponible - datos.cantidad
  await enviarMensaje(
    telefono,
    `✅ Registrado: *${datos.cantidad} ${insumo.unidad.toLowerCase()}* de *${insumo.nombre}* en *${lote.nombre}*.\n` +
    `📦 Stock restante: ${stockRestante} ${insumo.unidad.toLowerCase()}`
  )

  logger.info(`Egreso registrado — lote: ${lote.nombre}, insumo: ${insumo.nombre}, cantidad: ${datos.cantidad}`)
}

// ── Helpers ───────────────────────────────────────────────────────
async function actualizarEstado(audioId: string, estado: string) {
  await prisma.audioRegistro.update({
    where: { id: audioId },
    data:  { estadoProceso: estado as any },
  })
}

function mapearCategoria(categoriaInsumo: string): string {
  const mapa: Record<string, string> = {
    'COMBUSTIBLE':              'COMBUSTIBLE',
    'AGROQUIMICO_HERBICIDA':    'PROTECCION_CULTIVO',
    'AGROQUIMICO_INSECTICIDA':  'PROTECCION_CULTIVO',
    'AGROQUIMICO_FUNGICIDA':    'PROTECCION_CULTIVO',
    'FERTILIZANTE':             'FERTILIZACION',
    'SEMILLA':                  'SEMILLA',
  }
  return mapa[categoriaInsumo] ?? 'OTRO'
}
