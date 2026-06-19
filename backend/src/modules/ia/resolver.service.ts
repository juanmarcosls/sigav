import { prisma } from '../../config/prisma'
import { logger } from '../../utils/logger'
import { DatosEgreso, DatosIngreso } from './prompts'

// ── Buscar lote por nombre o alias ────────────────────────────────
// Claude devuelve el nombre tal como lo dijo el productor.
// Buscamos primero exacto, luego por alias, luego fuzzy.
export async function resolverLote(nombreRaw: string, organizacionId: string) {
  const nombre = nombreRaw.toLowerCase().trim()

  const lotes = await prisma.lote.findMany({
    where: { campo: { organizacionId } },
    include: { campo: true },
  })

  // 1. Búsqueda exacta (case insensitive)
  const exacto = lotes.find(l => l.nombre.toLowerCase() === nombre)
  if (exacto) return exacto

  // 2. Búsqueda por alias
  const porAlias = lotes.find(l =>
    l.aliases.some(a => a.toLowerCase() === nombre)
  )
  if (porAlias) return porAlias

  // 3. Búsqueda parcial — el productor puede decir "el tala" y el lote se llama "Lote El Tala"
  const parcial = lotes.find(l =>
    l.nombre.toLowerCase().includes(nombre) ||
    nombre.includes(l.nombre.toLowerCase())
  )
  if (parcial) return parcial

  logger.warn(`Lote no encontrado: "${nombreRaw}"`)
  return null
}

// ── Buscar insumo por nombre o alias ─────────────────────────────
export async function resolverInsumo(nombreRaw: string, organizacionId: string) {
  const nombre = nombreRaw.toLowerCase().trim()

  const insumos = await prisma.insumo.findMany({
    where: { organizacionId },
  })

  const exacto = insumos.find(i => i.nombre.toLowerCase() === nombre)
  if (exacto) return exacto

  const porAlias = insumos.find(i =>
    i.aliases.some(a => a.toLowerCase() === nombre)
  )
  if (porAlias) return porAlias

  const parcial = insumos.find(i =>
    i.nombre.toLowerCase().includes(nombre) ||
    nombre.includes(i.nombre.toLowerCase())
  )
  if (parcial) return parcial

  logger.warn(`Insumo no encontrado: "${nombreRaw}"`)
  return null
}

// ── Buscar depósito principal de la organización ──────────────────
export async function resolverDepositoPrincipal(organizacionId: string) {
  return prisma.deposito.findFirst({
    where: { organizacionId },
    orderBy: { creadoEn: 'asc' },
  })
}

// ── Buscar campaña activa de un lote ─────────────────────────────
export async function resolverCampanaActiva(loteId: string) {
  return prisma.campana.findFirst({
    where: {
      loteId,
      fechaFin: null,         // Sin fecha de fin = campaña activa
    },
    orderBy: { fechaInicio: 'desc' },
  })
}

// ── Validar que hay suficiente stock para un egreso ───────────────
export async function validarStock(
  insumoId:   string,
  depositoId: string,
  cantidad:   number
): Promise<{ ok: boolean; disponible: number }> {
  const stock = await prisma.stockActual.findUnique({
    where: { insumoId_depositoId: { insumoId, depositoId } },
  })

  const disponible = stock?.cantidad ?? 0
  return {
    ok:          disponible >= cantidad,
    disponible,
  }
}

// ── Normalizar unidad de medida ───────────────────────────────────
// Claude puede devolver "litros", "lt", "L", "lts" — normalizamos
export function normalizarUnidad(unidadRaw: string): string {
  const u = unidadRaw.toLowerCase().trim()
  const mapa: Record<string, string> = {
    'l': 'LITROS', 'lt': 'LITROS', 'lts': 'LITROS', 'litro': 'LITROS', 'litros': 'LITROS',
    'kg': 'KILOS', 'kilo': 'KILOS', 'kilos': 'KILOS', 'kilogramo': 'KILOS', 'kilogramos': 'KILOS',
    'g': 'GRAMOS', 'gr': 'GRAMOS', 'gramo': 'GRAMOS', 'gramos': 'GRAMOS',
    'tn': 'TONELADAS', 'ton': 'TONELADAS', 'tonelada': 'TONELADAS', 'toneladas': 'TONELADAS',
    'u': 'UNIDADES', 'un': 'UNIDADES', 'unidad': 'UNIDADES', 'unidades': 'UNIDADES',
    'bolsa': 'BOLSAS', 'bolsas': 'BOLSAS',
  }
  return mapa[u] ?? 'UNIDADES'
}
