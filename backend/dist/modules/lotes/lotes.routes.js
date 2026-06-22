"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.lotesRoutes = lotesRoutes;
const prisma_1 = require("../../config/prisma");
async function lotesRoutes(app) {
    const auth = { onRequest: [app.authenticate] };
    // ── GET /api/lotes — listar todos los lotes de la org ────────
    app.get('/', auth, async (request, reply) => {
        const { organizacionId } = request.user;
        const lotes = await prisma_1.prisma.lote.findMany({
            where: { campo: { organizacionId } },
            include: {
                campo: { select: { nombre: true } },
                campanas: {
                    where: { fechaFin: null }, // Solo campaña activa
                    select: { id: true, nombre: true, cultivo: true, presupuesto: true },
                    take: 1,
                },
                _count: { select: { movimientos: true } },
            },
            orderBy: { nombre: 'asc' },
        });
        return reply.send(lotes.map(l => ({
            id: l.id,
            nombre: l.nombre,
            hectareas: l.hectareas,
            campo: l.campo.nombre,
            campanaActiva: l.campanas[0] ?? null,
            totalMovimientos: l._count.movimientos,
        })));
    });
    // ── GET /api/lotes/:id — detalle de un lote ──────────────────
    app.get('/:id', auth, async (request, reply) => {
        const { id } = request.params;
        const { organizacionId } = request.user;
        const lote = await prisma_1.prisma.lote.findFirst({
            where: { id, campo: { organizacionId } },
            include: {
                campo: true,
                campanas: {
                    orderBy: { fechaInicio: 'desc' },
                    take: 5,
                    include: {
                        costos: {
                            select: { categoriaGasto: true, montoUsd: true },
                        },
                    },
                },
            },
        });
        if (!lote)
            return reply.code(404).send({ error: 'Lote no encontrado' });
        // Calcular costo total por campaña
        const campanasConCosto = lote.campanas.map(c => {
            const costoTotalUsd = c.costos.reduce((sum, costo) => sum + costo.montoUsd, 0);
            const costoUsdHa = lote.hectareas > 0 ? costoTotalUsd / lote.hectareas : 0;
            const desvio = c.presupuesto ? costoUsdHa - c.presupuesto : null;
            return {
                id: c.id,
                nombre: c.nombre,
                cultivo: c.cultivo,
                fechaInicio: c.fechaInicio,
                fechaFin: c.fechaFin,
                presupuesto: c.presupuesto,
                costoTotalUsd,
                costoUsdHa: Math.round(costoUsdHa * 100) / 100,
                desvioUsdHa: desvio !== null ? Math.round(desvio * 100) / 100 : null,
                activa: c.fechaFin === null,
            };
        });
        return reply.send({ ...lote, campanas: campanasConCosto });
    });
    // ── GET /api/lotes/:id/movimientos — historial de movimientos ─
    app.get('/:id/movimientos', auth, async (request, reply) => {
        const { id } = request.params;
        const { page = 1, limit = 20 } = request.query;
        const { organizacionId } = request.user;
        const [movimientos, total] = await prisma_1.prisma.$transaction([
            prisma_1.prisma.movimientoStock.findMany({
                where: { loteId: id, lote: { campo: { organizacionId } } },
                include: {
                    insumo: { select: { nombre: true, unidad: true } },
                    usuario: { select: { nombre: true } },
                },
                orderBy: { fechaRegistro: 'desc' },
                skip: (page - 1) * limit,
                take: Number(limit),
            }),
            prisma_1.prisma.movimientoStock.count({
                where: { loteId: id },
            }),
        ]);
        return reply.send({
            data: movimientos,
            total,
            page: Number(page),
            pages: Math.ceil(total / limit),
        });
    });
}
//# sourceMappingURL=lotes.routes.js.map