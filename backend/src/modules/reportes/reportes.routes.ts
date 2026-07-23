import { FastifyInstance } from 'fastify'
import { generarReportePdf } from './reporte.service'
import { generarReporteExcel } from './excel.service'
import { logger } from '../../utils/logger'
import { requiereRol, ROLES_EXPORTAR_REPORTES } from '../../utils/permisos'

export async function reportesRoutes(app: FastifyInstance) {
  // Exportar reportes: todos menos OPERARIO.
  const auth = { onRequest: [app.authenticate, requiereRol(...ROLES_EXPORTAR_REPORTES)] }

  // ── GET /api/reportes/pdf — descarga el reporte ejecutivo en PDF ─
  app.get('/pdf', auth, async (request, reply) => {
    const { organizacionId } = request.user as any

    try {
      const pdfBuffer = await generarReportePdf(organizacionId)
      const nombreArchivo = `SIGAV_reporte_${new Date().toISOString().split('T')[0]}.pdf`

      reply
        .header('Content-Type', 'application/pdf')
        .header('Content-Disposition', `attachment; filename="${nombreArchivo}"`)
        .send(pdfBuffer)

    } catch (error) {
      logger.error('Error generando PDF:', error)
      reply.code(500).send({ error: 'No se pudo generar el reporte. Intentá de nuevo.' })
    }
  })

  // ── GET /api/reportes/excel — descarga el reporte completo en Excel ─
  app.get('/excel', auth, async (request, reply) => {
    const { organizacionId } = request.user as any

    try {
      const excelBuffer = await generarReporteExcel(organizacionId)
      const nombreArchivo = `SIGAV_reporte_${new Date().toISOString().split('T')[0]}.xlsx`

      reply
        .header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        .header('Content-Disposition', `attachment; filename="${nombreArchivo}"`)
        .send(excelBuffer)

    } catch (error) {
      logger.error('Error generando Excel:', error)
      reply.code(500).send({ error: 'No se pudo generar el Excel. Intentá de nuevo.' })
    }
  })
}
