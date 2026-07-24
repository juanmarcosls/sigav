import { prisma } from '../../config/prisma'
import { logger } from '../../utils/logger'
import { TipoCultivo, CategoriaHacienda } from '@prisma/client'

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
  const stockConDeposito = await prisma.stockActual.findFirst({
    where: {
      insumoId,
      deposito: { organizacionId },
      cantidad: { gt: 0 },
    },
    include: { deposito: true },
    orderBy: { cantidad: 'desc' },
  })
  if (stockConDeposito) return stockConDeposito.deposito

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

// ─────────────────────────────────────────────
// NUEVO — mapeo de texto libre a enums fijos (cultivo / hacienda)
// A diferencia de lote/insumo, no son entidades buscadas en la base
// por similitud: son un enum chico y cerrado, así que un mapeo
// literal de alias es más simple y confiable que fuzzy-matching.
// ─────────────────────────────────────────────

const ALIASES_CULTIVO: Record<string, TipoCultivo> = {
  soja: 'SOJA',
  maiz: 'MAIZ', 'maíz': 'MAIZ',
  trigo: 'TRIGO',
  girasol: 'GIRASOL',
  avena: 'AVENA',
  sorgo: 'SORGO',
  alfalfa: 'ALFALFA',
}

export function mapearCultivo(textoRaw: string | undefined | null): TipoCultivo | null {
  if (!textoRaw) return null
  return ALIASES_CULTIVO[textoRaw.toLowerCase().trim()] ?? null
}

const ALIASES_CATEGORIA_HACIENDA: Record<string, CategoriaHacienda> = {
  toro: 'TORO', toros: 'TORO',
  vaca: 'VACA', vacas: 'VACA',
  vaquillona: 'VAQUILLONA', vaquillonas: 'VAQUILLONA',
  novillo: 'NOVILLO', novillos: 'NOVILLO',
  novillito: 'NOVILLITO', novillitos: 'NOVILLITO',
  ternero: 'TERNERO', terneros: 'TERNERO',
  ternera: 'TERNERA', terneras: 'TERNERA',
}

export function mapearCategoriaHacienda(textoRaw: string | undefined | null): CategoriaHacienda | null {
  if (!textoRaw) return null
  return ALIASES_CATEGORIA_HACIENDA[textoRaw.toLowerCase().trim()] ?? null
}

// ── Depósito para un movimiento de grano ──────────────────────────
// Mismo criterio que resolverDepositoParaInsumo (preferir donde ya
// hay stock de ese cultivo), pero si no hay stock en ningún lado
// prioriza un depósito de tipo SILO antes que cualquier otro.
export async function resolverDepositoParaGrano(cultivo: TipoCultivo, organizacionId: string) {
  const stockConDeposito = await prisma.stockGrano.findFirst({
    where: {
      cultivo,
      deposito: { organizacionId },
      toneladas: { gt: 0 },
    },
    include: { deposito: true },
    orderBy: { toneladas: 'desc' },
  })
  if (stockConDeposito) return stockConDeposito.deposito

  const silo = await prisma.deposito.findFirst({
    where: { organizacionId, tipo: 'SILO' },
    orderBy: { creadoEn: 'asc' },
  })
  if (silo) return silo

  return resolverDepositoPrincipal(organizacionId)
}
