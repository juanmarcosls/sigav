"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.env = void 0;
const zod_1 = require("zod");
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
const envSchema = zod_1.z.object({
    DATABASE_URL: zod_1.z.string().min(1),
    REDIS_URL: zod_1.z.string().min(1),
    GEMINI_API_KEY: zod_1.z.string().min(1),
    JWT_SECRET: zod_1.z.string().min(16),
    PORT: zod_1.z.string().default('3000').transform(Number),
    NODE_ENV: zod_1.z.string().default('development'),
    // URL pública del frontend desplegado — usada para configurar CORS en producción
    FRONTEND_URL: zod_1.z.string().optional(),
    // WhatsApp (los agregás cuando tengas la cuenta de Meta)
    WHATSAPP_TOKEN: zod_1.z.string().optional(),
    WHATSAPP_PHONE_NUMBER_ID: zod_1.z.string().optional(),
    WHATSAPP_VERIFY_TOKEN: zod_1.z.string().optional(),
});
const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
    console.error('❌ Variables de entorno inválidas:');
    console.error(parsed.error.flatten().fieldErrors);
    process.exit(1);
}
exports.env = parsed.data;
//# sourceMappingURL=env.js.map