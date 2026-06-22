"use strict";
// backend/src/scripts/test-egreso.ts
// Simula el registro de un egreso SIN pasar por WhatsApp ni Whisper.
// Útil para probar que el cálculo de costos funciona antes de conectar WhatsApp real.
// Ejecutar: npx ts-node src/scripts/test-egreso.ts
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const prisma_1 = require("../config/prisma");
const cotizacion_service_1 = require("../modules/cotizacion/cotizacion.service");
const dotenv = __importStar(require("dotenv"));
dotenv.config();
async function main() {
    console.log('🧪 Simulando un egreso completo (Gasoil en El Tala)\n');
    // 1. Buscar usuario, lote, insumo y depósito del seed
    const usuario = await prisma_1.prisma.usuario.findUnique({ where: { telefono: '5493516000000' } });
    const lote = await prisma_1.prisma.lote.findUnique({ where: { id: 'lote-el-tala' } });
    const insumo = await prisma_1.prisma.insumo.findUnique({ where: { id: 'insumo-gasoil' } });
    const deposito = await prisma_1.prisma.deposito.findUnique({ where: { id: 'deposito-tanque-gasoil' } });
    const campana = await prisma_1.prisma.campana.findFirst({ where: { loteId: 'lote-el-tala', fechaFin: null } });
    if (!usuario || !lote || !insumo || !deposito) {
        console.error('❌ Faltan datos base. Corré primero: npm run db:seed');
        process.exit(1);
    }
    console.log(`Usuario:  ${usuario.nombre}`);
    console.log(`Lote:     ${lote.nombre}`);
    console.log(`Insumo:   ${insumo.nombre}`);
    console.log(`Depósito: ${deposito.nombre}`);
    console.log(`Campaña:  ${campana?.nombre ?? '(sin campaña activa)'}\n`);
    // 2. Cantidad simulada del egreso
    const cantidad = 300; // 300 litros de gasoil, como en el ejemplo original
    // 3. Buscar el precio de stock cargado en el seed
    const stockActual = await prisma_1.prisma.stockActual.findUnique({
        where: { insumoId_depositoId: { insumoId: insumo.id, depositoId: deposito.id } },
    });
    if (!stockActual?.costoUsd) {
        console.error('❌ El insumo no tiene precio de referencia. Revisá el seed.');
        process.exit(1);
    }
    // 4. Cotización del dólar
    const { promedio: cotizacionDolar } = await (0, cotizacion_service_1.obtenerCotizacionDolar)();
    console.log(`💵 Cotización dólar: ${cotizacionDolar}`);
    const montoUsd = Math.round(stockActual.costoUsd * cantidad * 100) / 100;
    const montoArs = Math.round(montoUsd * cotizacionDolar * 100) / 100;
    console.log(`📊 Cálculo: ${cantidad} litros × USD ${stockActual.costoUsd}/litro = USD ${montoUsd} (≈ ARS ${montoArs})\n`);
    // 5. Registrar todo en una transacción (igual que el worker real)
    await prisma_1.prisma.$transaction(async (tx) => {
        const movimiento = await tx.movimientoStock.create({
            data: {
                tipo: 'EGRESO',
                cantidad,
                insumoId: insumo.id,
                depositoId: deposito.id,
                loteId: lote.id,
                campanaId: campana?.id,
                usuarioId: usuario.id,
                observaciones: 'Aplicación simulada — prueba de cálculo de costos',
                fechaLabor: new Date(),
                precioUnitarioUsd: stockActual.costoUsd,
                cotizacionUsd: cotizacionDolar,
            },
        });
        await tx.stockActual.update({
            where: { insumoId_depositoId: { insumoId: insumo.id, depositoId: deposito.id } },
            data: { cantidad: { decrement: cantidad } },
        });
        if (campana) {
            await tx.costoLote.create({
                data: {
                    campanaId: campana.id,
                    movimientoId: movimiento.id,
                    categoriaGasto: 'COMBUSTIBLE',
                    descripcion: `Aplicación simulada — ${cantidad} litros de ${insumo.nombre}`,
                    montoUsd,
                    montoArs,
                },
            });
            console.log('✅ CostoLote creado correctamente');
        }
        else {
            console.log('⚠️  No hay campaña activa en este lote, no se generó CostoLote');
        }
        console.log(`✅ Movimiento de stock creado: ${movimiento.id}`);
    });
    console.log('\n🎉 Listo. Recargá el dashboard — el gráfico de evolución y la torta ya deberían tener datos.');
}
main()
    .catch((e) => console.error('❌ Error:', e))
    .finally(() => prisma_1.prisma.$disconnect());
//# sourceMappingURL=test-egreso.js.map