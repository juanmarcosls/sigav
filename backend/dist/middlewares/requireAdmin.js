"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireAdmin = requireAdmin;
// Se usa como segundo guard, después de app.authenticate, en rutas que
// solo el administrador de la organización debería poder ejecutar
// (crear/editar/desactivar usuarios, por ejemplo).
async function requireAdmin(request, reply) {
    const { rol } = request.user;
    if (rol !== 'ADMIN') {
        reply.code(403).send({ error: 'Esta acción requiere permisos de administrador' });
    }
}
//# sourceMappingURL=requireAdmin.js.map