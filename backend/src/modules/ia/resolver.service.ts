// backend/src/modules/ia/resolver.service.ts
import { prisma } from '../../config/prisma'
import { logger } from '../../utils/logger'

export async function resolverLote(nombreRaw: string, organizacionId: string) {
  const nombre = nombreRaw.toLowerCase().trim()
  const lotes = await prisma.lote.findMany({
    where: { campo: { organizacionId } },
    include: { campo: true },
  })
  const exacto = lotes.find(l => l.nombre.toLowerCase() === nombre)
  if (exacto) return exacto
  const porAlias = lotes.find(l => l.aliases.some(a => a.toLowerCase() === nombre))
  if (porAlias) return porAlias
  const parcial = lotes.find(l =>
    l.nombre.toLowerCase().includes(nombre) || nombre.includes(l.nombre.toLowerCase())
  )
  if (parcial) return parcial
  logger.warn(`Lote no encontrado: "${nombreRaw}"`)
  return null
}

export async function resolverInsumo(nombreRaw: string, organizacionId: string) {
  const nombre = nombreRaw.toLowerCase().trim()
  const insumos = await prisma.insumo.findMany({ where: { organizacionId } })
  const exacto = insumos.find(i => i.nombre.toLowerCase() === nombre)
  if (exacto) return exacto
  const porAlias = insumos.find(i => i.aliases.some(a => a.toLowerCase() === nombre))
  if (porAlias) return porAlias
  const parcial = insumos.find(i =>
    i.nombre.toLowerCase().includes(nombre) || nombre.includes(i.nombre.toLowerCase())
  )
  if (parcial) return parcial
  logger.warn(`Insumo no encontrado: "${nombreRaw}"`)
  return null
}

// ── Buscar el depósito donde hay stock del insumo específico ──────
// En vez de devolver el primer depósito, busca donde está el insumo.
export async function resolverDepositoParaInsumo(insumoId: string, organizacionId: string) {
  // Primero buscamos el depósito que tiene stock de ese insumo
  const stockConDeposito = await prisma.stockActual.findFirst({
    where: {
      insumoId,
      deposito: { organizacionId },
      cantidad: { gt: 0 },
    },
    include: { deposito: true },
    orderBy: { cantidad: 'desc' }, // El que tiene más stock
  })

  if (stockConDeposito) return stockConDeposito.deposito

  // Si no hay stock en ningún depósito, devolvemos el principal
  return resolverDepositoPrincipal(organizacionId)
}

export async function resolverDepositoPrincipal(organizacionId: string) {
  return prisma.deposito.findFirst({
    where: { organizacionId },
    orderBy: { creadoEn: 'asc' },
  })
}

export async function resolverCampanaActiva(loteId: string) {
  return prisma.campana.findFirst({
    where: { loteId, fechaFin: null },
    orderBy: { fechaInicio: 'desc' },
  })
}

export async function validarStock(insumoId: string, depositoId: string, cantidad: number) {
  const stock = await prisma.stockActual.findUnique({
    where: { insumoId_depositoId: { insumoId, depositoId } },
  })
  const disponible = stock?.cantidad ?? 0
  return { ok: disponible >= cantidad, disponible }
}
