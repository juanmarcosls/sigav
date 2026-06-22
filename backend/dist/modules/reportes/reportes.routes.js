"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.reportesRoutes = reportesRoutes;
const reporte_service_1 = require("./reporte.service");
const excel_service_1 = require("./excel.service");
const logger_1 = require("../../utils/logger");
async function reportesRoutes(app) {
    const auth = { onRequest: [app.authenticate] };
    // ── GET /api/reportes/pdf — descarga el reporte ejecutivo en PDF ─
    app.get('/pdf', auth, async (request, reply) => {
        const { organizacionId } = request.user;
        try {
            const pdfBuffer = await (0, reporte_service_1.generarReportePdf)(organizacionId);
            const nombreArchivo = `SIGAV_reporte_${new Date().toISOString().split('T')[0]}.pdf`;
            reply
                .header('Content-Type', 'application/pdf')
                .header('Content-Disposition', `attachment; filename="${nombreArchivo}"`)
                .send(pdfBuffer);
        }
        catch (error) {
            logger_1.logger.error('Error generando PDF:', error);
            reply.code(500).send({ error: 'No se pudo generar el reporte. Intentá de nuevo.' });
        }
    });
    // ── GET /api/reportes/excel — descarga el reporte completo en Excel ─
    app.get('/excel', auth, async (request, reply) => {
        const { organizacionId } = request.user;
        try {
            const excelBuffer = await (0, excel_service_1.generarReporteExcel)(organizacionId);
            const nombreArchivo = `SIGAV_reporte_${new Date().toISOString().split('T')[0]}.xlsx`;
            reply
                .header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
                .header('Content-Disposition', `attachment; filename="${nombreArchivo}"`)
                .send(excelBuffer);
        }
        catch (error) {
            logger_1.logger.error('Error generando Excel:', error);
            reply.code(500).send({ error: 'No se pudo generar el Excel. Intentá de nuevo.' });
        }
    });
}
//# sourceMappingURL=reportes.routes.js.map