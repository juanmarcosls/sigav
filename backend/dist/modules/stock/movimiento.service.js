"use strict";
// backend/src/modules/stock/movimiento.service.ts
//
// Centraliza la lógica de editar/eliminar un movimiento de stock,
// asegurando que el StockActual y el CostoLote asociado (si existe)
// se ajusten en la misma transacción — así nunca quedan desincronizados.
Object.defineProperty(exports, "__esModule", { value: true });
exports.obtenerMovimientoConDetalle = obtenerMovimientoConDetalle;
exports.editarMovimiento = editarMovimiento;
exports.eliminarMovimiento = eliminarMovimiento;
const prisma_1 = require("../../config/prisma");
const logger_1 = require("../../utils/logger");
async function obtenerMovimientoConDetalle(id, organizacionId) {
    return prisma_1.prisma.movimientoStock.findFirst({
        where: { id, deposito: { organizacionId } },
        include: {
            insumo: { select: { nombre: true, unidad: true } },
            deposito: { select: { nombre: true } },
            lote: { select: { nombre: true } },
            usuario: { select: { nombre: true } },
            costos: true, // CostoLote generado a partir de este movimiento, si existe
        },
    });
}
// ── Editar un movimiento existente ────────────────────────────────
async function editarMovimiento(id, organizacionId, cambios) {
    const movimiento = await obtenerMovimientoConDetalle(id, organizacionId);
    if (!movimiento)
        throw new Error('Movimiento no encontrado');
    const cantidadAnterior = movimiento.cantidad;
    const cantidadNueva = cambios.cantidad ?? cantidadAnterior;
    const diferencia = cantidadNueva - cantidadAnterior;
    if (cambios.cantidad !== undefined && cambios.cantidad <= 0) {
        throw new Error('La cantidad debe ser mayor a cero');
    }
    // Validar que el ajuste no deje el stock en negativo
    if (diferencia !== 0) {
        const signo = movimiento.tipo === 'EGRESO' || movimiento.tipo === 'DEVOLUCION' ? -1 : 1;
        const stockActual = await prisma_1.prisma.stockActual.findUnique({
            where: { insumoId_depositoId: { insumoId: movimiento.insumoId, depositoId: movimiento.depositoId } },
        });
        const stockResultante = (stockActual?.cantidad ?? 0) + signo * diferencia;
        if (stockResultante < 0) {
            throw new Error(`Ese cambio dejaría el stock de ${movimiento.insumo.nombre} en negativo ` +
                `(quedaría en ${Math.round(stockResultante * 100) / 100} ${movimiento.insumo.unidad.toLowerCase()}). ` +
                `Verificá si hubo otros movimientos posteriores.`);
        }
    }
    await prisma_1.prisma.$transaction(async (tx) => {
        // 1. Actualizar el movimiento en sí
        await tx.movimientoStock.update({
            where: { id },
            data: {
                ...(cambios.cantidad !== undefined && { cantidad: cambios.cantidad }),
                ...(cambios.observaciones !== undefined && { observaciones: cambios.observaciones }),
                ...(cambios.fechaLabor !== undefined && { fechaLabor: cambios.fechaLabor }),
            },
        });
        // 2. Ajustar el stock según la diferencia de cantidad y el tipo de movimiento
        // EGRESO: a mayor cantidad, menos stock. INGRESO: a mayor cantidad, más stock.
        if (diferencia !== 0) {
            const signo = movimiento.tipo === 'EGRESO' || movimiento.tipo === 'DEVOLUCION' ? -1 : 1;
            await tx.stockActual.update({
                where: { insumoId_depositoId: { insumoId: movimiento.insumoId, depositoId: movimiento.depositoId } },
                data: { cantidad: { increment: signo * diferencia } },
            });
        }
        // 3. Ajustar el CostoLote proporcionalmente si existe y cambió la cantidad
        if (movimiento.costos.length > 0 && diferencia !== 0 && cantidadAnterior > 0) {
            const factor = cantidadNueva / cantidadAnterior;
            for (const costo of movimiento.costos) {
                await tx.costoLote.update({
                    where: { id: costo.id },
                    data: {
                        montoUsd: Math.round(costo.montoUsd * factor * 100) / 100,
                        montoArs: Math.round(costo.montoArs * factor * 100) / 100,
                    },
                });
            }
        }
    });
    logger_1.logger.info(`Movimiento ${id} editado — diferencia de cantidad: ${diferencia}`);
    return obtenerMovimientoConDetalle(id, organizacionId);
}
// ── Eliminar un movimiento y revertir sus efectos ─────────────────
async function eliminarMovimiento(id, organizacionId) {
    const movimiento = await obtenerMovimientoConDetalle(id, organizacionId);
    if (!movimiento)
        throw new Error('Movimiento no encontrado');
    await prisma_1.prisma.$transaction(async (tx) => {
        // 1. Revertir el efecto sobre el stock (operación inversa a la que hizo el movimiento)
        const signo = movimiento.tipo === 'EGRESO' || movimiento.tipo === 'DEVOLUCION' ? 1 : -1;
        await tx.stockActual.update({
            where: { insumoId_depositoId: { insumoId: movimiento.insumoId, depositoId: movimiento.depositoId } },
            data: { cantidad: { increment: signo * movimiento.cantidad } },
        });
        // 2. Borrar los CostoLote asociados (la relación se borra por cascada al borrar el movimiento,
        //    pero lo hacemos explícito para que quede claro en el log)
        if (movimiento.costos.length > 0) {
            await tx.costoLote.deleteMany({ where: { movimientoId: id } });
        }
        // 3. Borrar el movimiento
        await tx.movimientoStock.delete({ where: { id } });
    });
    logger_1.logger.info(`Movimiento ${id} eliminado y revertido del stock`);
}
//# sourceMappingURL=movimiento.service.js.map