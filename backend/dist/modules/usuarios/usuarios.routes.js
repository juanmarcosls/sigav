"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.usuariosRoutes = usuariosRoutes;
const zod_1 = require("zod");
const prisma_1 = require("../../config/prisma");
const requireAdmin_1 = require("../../middlewares/requireAdmin");
const crearUsuarioSchema = zod_1.z.object({
    nombre: zod_1.z.string().min(2, 'El nombre es muy corto'),
    telefono: zod_1.z.string()
        .min(10, 'El teléfono debe incluir código de país y área')
        .regex(/^\d+$/, 'Solo números, sin espacios ni símbolos'),
    email: zod_1.z.string().email('Email inválido').optional().or(zod_1.z.literal('')),
    rol: zod_1.z.enum(['ADMIN', 'AGRONOMO', 'OPERARIO', 'CONTABLE']),
});
const editarUsuarioSchema = zod_1.z.object({
    nombre: zod_1.z.string().min(2).optional(),
    email: zod_1.z.string().email().optional().or(zod_1.z.literal('')),
    rol: zod_1.z.enum(['ADMIN', 'AGRONOMO', 'OPERARIO', 'CONTABLE']).optional(),
    activo: zod_1.z.boolean().optional(),
});
async function usuariosRoutes(app) {
    // Todas las rutas de este módulo requieren estar logueado Y ser ADMIN
    const soloAdmin = { onRequest: [app.authenticate, requireAdmin_1.requireAdmin] };
    // ── GET /api/usuarios — listar todos los usuarios de la organización ─
    app.get('/', soloAdmin, async (request, reply) => {
        const { organizacionId } = request.user;
        const usuarios = await prisma_1.prisma.usuario.findMany({
            where: { organizacionId },
            select: {
                id: true, nombre: true, telefono: true, email: true,
                rol: true, activo: true, creadoEn: true,
                _count: { select: { audios: true, movimientos: true } },
            },
            orderBy: [{ activo: 'desc' }, { creadoEn: 'asc' }],
        });
        return reply.send(usuarios.map(u => ({
            id: u.id,
            nombre: u.nombre,
            telefono: u.telefono,
            email: u.email,
            rol: u.rol,
            activo: u.activo,
            creadoEn: u.creadoEn,
            audiosEnviados: u._count.audios,
            movimientos: u._count.movimientos,
        })));
    });
    // ── POST /api/usuarios — crear un usuario nuevo ──────────────────
    app.post('/', soloAdmin, async (request, reply) => {
        const body = crearUsuarioSchema.safeParse(request.body);
        if (!body.success) {
            return reply.code(400).send({ error: 'Datos inválidos', detalle: body.error.flatten().fieldErrors });
        }
        const { organizacionId } = request.user;
        const { nombre, telefono, email, rol } = body.data;
        // El teléfono debe ser único en todo el sistema (es la clave de WhatsApp)
        const existente = await prisma_1.prisma.usuario.findUnique({ where: { telefono } });
        if (existente) {
            return reply.code(409).send({ error: 'Ese número de WhatsApp ya está registrado en el sistema' });
        }
        const usuario = await prisma_1.prisma.usuario.create({
            data: {
                nombre,
                telefono,
                email: email || null,
                rol,
                organizacionId,
            },
        });
        return reply.code(201).send({
            id: usuario.id, nombre: usuario.nombre, telefono: usuario.telefono,
            email: usuario.email, rol: usuario.rol, activo: usuario.activo,
        });
    });
    // ── PATCH /api/usuarios/:id — editar un usuario existente ───────
    app.patch('/:id', soloAdmin, async (request, reply) => {
        const { id } = request.params;
        const { organizacionId, usuarioId: miPropioId } = request.user;
        const body = editarUsuarioSchema.safeParse(request.body);
        if (!body.success) {
            return reply.code(400).send({ error: 'Datos inválidos', detalle: body.error.flatten().fieldErrors });
        }
        // Verificar que el usuario a editar pertenece a la misma organización
        const objetivo = await prisma_1.prisma.usuario.findFirst({ where: { id, organizacionId } });
        if (!objetivo)
            return reply.code(404).send({ error: 'Usuario no encontrado' });
        // Evitar que un admin se quite a sí mismo el rol de admin o se desactive,
        // para que la organización no quede sin ningún administrador activo
        if (id === miPropioId) {
            if (body.data.rol && body.data.rol !== 'ADMIN') {
                return reply.code(400).send({ error: 'No podés cambiar tu propio rol de administrador' });
            }
            if (body.data.activo === false) {
                return reply.code(400).send({ error: 'No podés desactivar tu propia cuenta' });
            }
        }
        const actualizado = await prisma_1.prisma.usuario.update({
            where: { id },
            data: {
                ...(body.data.nombre !== undefined && { nombre: body.data.nombre }),
                ...(body.data.email !== undefined && { email: body.data.email || null }),
                ...(body.data.rol !== undefined && { rol: body.data.rol }),
                ...(body.data.activo !== undefined && { activo: body.data.activo }),
            },
        });
        return reply.send({
            id: actualizado.id, nombre: actualizado.nombre, telefono: actualizado.telefono,
            email: actualizado.email, rol: actualizado.rol, activo: actualizado.activo,
        });
    });
    // ── DELETE /api/usuarios/:id — desactivar (no se borra físicamente) ─
    // No eliminamos usuarios de la base de datos porque están referenciados
    // en movimientos y audios históricos. En su lugar, los desactivamos.
    app.delete('/:id', soloAdmin, async (request, reply) => {
        const { id } = request.params;
        const { organizacionId, usuarioId: miPropioId } = request.user;
        if (id === miPropioId) {
            return reply.code(400).send({ error: 'No podés desactivar tu propia cuenta' });
        }
        const objetivo = await prisma_1.prisma.usuario.findFirst({ where: { id, organizacionId } });
        if (!objetivo)
            return reply.code(404).send({ error: 'Usuario no encontrado' });
        await prisma_1.prisma.usuario.update({ where: { id }, data: { activo: false } });
        return reply.send({ ok: true, mensaje: 'Usuario desactivado correctamente' });
    });
}
//# sourceMappingURL=usuarios.routes.js.map