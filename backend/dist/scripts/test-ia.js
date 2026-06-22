"use strict";
// backend/src/scripts/test-ia.ts
// Prueba el flujo de IA con Gemini, usando un archivo de audio real.
// Ejecutar: npx ts-node src/scripts/test-ia.ts
//
// IMPORTANTE: como Gemini procesa audio (no texto suelto), necesitás
// un archivo de audio real. Grabá una nota de voz con tu celular
// diciendo algo como "tiramos 300 litros de gasoil en el lote El Tala",
// pasala a tu PC, y guardala como src/scripts/test-audio.ogg
// (o .mp3/.m4a, ajustando el mimeType más abajo).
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
const gemini_service_1 = require("../modules/ia/gemini.service");
const resolver_service_1 = require("../modules/ia/resolver.service");
const prisma_1 = require("../config/prisma");
const dotenv = __importStar(require("dotenv"));
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
dotenv.config();
const ORG_ID = 'org-test'; // Cambiá por el ID real de tu organización
async function main() {
    console.log('🧪 Test del flujo de IA con Gemini — SIGAV\n');
    console.log('═'.repeat(60));
    const audioPath = path.join(__dirname, 'test-audio.ogg');
    if (!fs.existsSync(audioPath)) {
        console.log('❌ No encontré src/scripts/test-audio.ogg');
        console.log('💡 Grabá un audio con tu celular diciendo algo como:');
        console.log('   "Tiramos 300 litros de gasoil en el lote El Tala"');
        console.log('   y guardalo en esa ruta para poder probar.');
        return;
    }
    const buffer = fs.readFileSync(audioPath);
    console.log(`🎙️  Audio cargado (${(buffer.length / 1024).toFixed(1)} KB)\n`);
    try {
        const entidad = await (0, gemini_service_1.procesarAudioConGemini)(buffer, 'audio/ogg');
        console.log(`📝 Transcripción: "${entidad.transcripcion}"`);
        console.log(`   Tipo:       ${entidad.tipo}`);
        console.log(`   Confianza:  ${entidad.confianza}`);
        console.log(`   Confirmar:  ${entidad.requiereConfirmacion}`);
        console.log(`   Datos:      ${JSON.stringify(entidad.datos, null, 2).replace(/\n/g, '\n               ')}`);
        console.log(`   Mensaje WA: "${entidad.mensajeConfirmacion}"`);
        if (entidad.advertencias?.length) {
            console.log(`   ⚠️  Advertencias: ${entidad.advertencias.join(', ')}`);
        }
        if (entidad.tipo === 'egreso_insumo' && entidad.datos) {
            const datos = entidad.datos;
            if (datos.lote) {
                const lote = await (0, resolver_service_1.resolverLote)(datos.lote, ORG_ID).catch(() => null);
                console.log(`   🗺️  Lote resuelto: ${lote ? `✅ ${lote.nombre}` : '❌ No encontrado'}`);
            }
            if (datos.insumo) {
                const insumo = await (0, resolver_service_1.resolverInsumo)(datos.insumo, ORG_ID).catch(() => null);
                console.log(`   📦 Insumo resuelto: ${insumo ? `✅ ${insumo.nombre}` : '❌ No encontrado'}`);
            }
        }
    }
    catch (error) {
        console.error('❌ Error:', error);
    }
    console.log('\n\n✅ Test completado');
}
main()
    .catch(console.error)
    .finally(() => prisma_1.prisma.$disconnect());
//# sourceMappingURL=test-ia.js.map