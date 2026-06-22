"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolverLote = resolverLote;
exports.resolverInsumo = resolverInsumo;
exports.resolverDepositoPrincipal = resolverDepositoPrincipal;
exports.resolverCampanaActiva = resolverCampanaActiva;
exports.validarStock = validarStock;
exports.normalizarUnidad = normalizarUnidad;
const prisma_1 = require("../../config/prisma");
const logger_1 = require("../../utils/logger");
// ── Buscar lote por nombre o alias ────────────────────────────────
// Claude devuelve el nombre tal como lo dijo el productor.
// Buscamos primero exacto, luego por alias, luego fuzzy.
async function resolverLote(nombreRaw, organizacionId) {
    const nombre = nombreRaw.toLowerCase().trim();
    const lotes = await prisma_1.prisma.lote.findMany({
        where: { campo: { organizacionId } },
        include: { campo: true },
    });
    // 1. Búsqueda exacta (case insensitive)
    const exacto = lotes.find(l => l.nombre.toLowerCase() === nombre);
    if (exacto)
        return exacto;
    // 2. Búsqueda por alias
    const porAlias = lotes.find(l => l.aliases.some(a => a.toLowerCase() === nombre));
    if (porAlias)
        return porAlias;
    // 3. Búsqueda parcial — el productor puede decir "el tala" y el lote se llama "Lote El Tala"
    const parcial = lotes.find(l => l.nombre.toLowerCase().includes(nombre) ||
        nombre.includes(l.nombre.toLowerCase()));
    if (parcial)
        return parcial;
    logger_1.logger.warn(`Lote no encontrado: "${nombreRaw}"`);
    return null;
}
// ── Buscar insumo por nombre o alias ─────────────────────────────
async function resolverInsumo(nombreRaw, organizacionId) {
    const nombre = nombreRaw.toLowerCase().trim();
    const insumos = await prisma_1.prisma.insumo.findMany({
        where: { organizacionId },
    });
    const exacto = insumos.find(i => i.nombre.toLowerCase() === nombre);
    if (exacto)
        return exacto;
    const porAlias = insumos.find(i => i.aliases.some(a => a.toLowerCase() === nombre));
    if (porAlias)
        return porAlias;
    const parcial = insumos.find(i => i.nombre.toLowerCase().includes(nombre) ||
        nombre.includes(i.nombre.toLowerCase()));
    if (parcial)
        return parcial;
    logger_1.logger.warn(`Insumo no encontrado: "${nombreRaw}"`);
    return null;
}
// ── Buscar depósito principal de la organización ──────────────────
async function resolverDepositoPrincipal(organizacionId) {
    return prisma_1.prisma.deposito.findFirst({
        where: { organizacionId },
        orderBy: { creadoEn: 'asc' },
    });
}
// ── Buscar campaña activa de un lote ─────────────────────────────
async function resolverCampanaActiva(loteId) {
    return prisma_1.prisma.campana.findFirst({
        where: {
            loteId,
            fechaFin: null, // Sin fecha de fin = campaña activa
        },
        orderBy: { fechaInicio: 'desc' },
    });
}
// ── Validar que hay suficiente stock para un egreso ───────────────
async function validarStock(insumoId, depositoId, cantidad) {
    const stock = await prisma_1.prisma.stockActual.findUnique({
        where: { insumoId_depositoId: { insumoId, depositoId } },
    });
    const disponible = stock?.cantidad ?? 0;
    return {
        ok: disponible >= cantidad,
        disponible,
    };
}
// ── Normalizar unidad de medida ───────────────────────────────────
// Claude puede devolver "litros", "lt", "L", "lts" — normalizamos
function normalizarUnidad(unidadRaw) {
    const u = unidadRaw.toLowerCase().trim();
    const mapa = {
        'l': 'LITROS', 'lt': 'LITROS', 'lts': 'LITROS', 'litro': 'LITROS', 'litros': 'LITROS',
        'kg': 'KILOS', 'kilo': 'KILOS', 'kilos': 'KILOS', 'kilogramo': 'KILOS', 'kilogramos': 'KILOS',
        'g': 'GRAMOS', 'gr': 'GRAMOS', 'gramo': 'GRAMOS', 'gramos': 'GRAMOS',
        'tn': 'TONELADAS', 'ton': 'TONELADAS', 'tonelada': 'TONELADAS', 'toneladas': 'TONELADAS',
        'u': 'UNIDADES', 'un': 'UNIDADES', 'unidad': 'UNIDADES', 'unidades': 'UNIDADES',
        'bolsa': 'BOLSAS', 'bolsas': 'BOLSAS',
    };
    return mapa[u] ?? 'UNIDADES';
}
//# sourceMappingURL=resolver.service.js.map