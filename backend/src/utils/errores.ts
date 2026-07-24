// Error de negocio "esperable" (stock insuficiente, depósito inválido, etc.)
// que las rutas HTTP saben traducir a un reply.code(statusCode) y que el
// flujo de voz en audio.routes.ts sabe traducir a una rama de "requiere
// confirmación" en vez de un error 500 genérico.
export class ErrorNegocio extends Error {
  statusCode: number

  constructor(message: string, statusCode = 400) {
    super(message)
    this.name = 'ErrorNegocio'
    this.statusCode = statusCode
  }
}
