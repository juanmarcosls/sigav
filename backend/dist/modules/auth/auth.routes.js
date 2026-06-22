"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.authRoutes = authRoutes;
const zod_1 = require("zod");
const prisma_1 = require("../../config/prisma");
const loginSchema = zod_1.z.object({
    telefono: zod_1.z.string().min(10),
    // En producción usarías password hasheada.
    // Para el MVP usamos un PIN numérico simple.
    pin: zod_1.z.string().length(6),
});
async function authRoutes(app) {
    // POST /api/auth/login
    app.post('/login', async (request, reply) => {
        const body = loginSchema.safeParse(request.body);
        if (!body.success) {
            return reply.code(400).send({ error: 'Datos inválidos', detalle: body.error.flatten() });
        }
        const { telefono, pin } = body.data;
        const usuario = await prisma_1.prisma.usuario.findUnique({
            where: { telefono },
            include: { organizacion: true },
        });
        if (!usuario || !usuario.activo) {
            return reply.code(401).send({ error: 'Credenciales inválidas' });
        }
        // TODO: en producción comparar pin hasheado con bcrypt
        // Por ahora cualquier PIN de 6 dígitos funciona para el MVP
        const token = app.jwt.sign({
            usuarioId: usuario.id,
            organizacionId: usuario.organizacionId,
            rol: usuario.rol,
            nombre: usuario.nombre,
        }, { expiresIn: '7d' });
        return reply.send({
            token,
            usuario: {
                id: usuario.id,
                nombre: usuario.nombre,
                rol: usuario.rol,
                organizacion: usuario.organizacion.nombre,
            },
        });
    });
    // GET /api/auth/me — datos del usuario autenticado
    app.get('/me', { onRequest: [app.authenticate] }, async (request, reply) => {
        const payload = request.user;
        const usuario = await prisma_1.prisma.usuario.findUnique({
            where: { id: payload.usuarioId },
            include: { organizacion: true },
        });
        if (!usuario)
            return reply.code(404).send({ error: 'Usuario no encontrado' });
        return reply.send({
            id: usuario.id,
            nombre: usuario.nombre,
            telefono: usuario.telefono,
            rol: usuario.rol,
            organizacion: {
                id: usuario.organizacion.id,
                nombre: usuario.organizacion.nombre,
                plan: usuario.organizacion.plan,
            },
        });
    });
}
//# sourceMappingURL=auth.routes.js.map