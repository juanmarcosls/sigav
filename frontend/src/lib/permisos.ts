// frontend/src/lib/permisos.ts
//
// Espejo en el frontend de la matriz de permisos ya aprobada.
// Se usa para mostrar/ocultar botones y secciones — la seguridad
// real la hace siempre el backend (ver utils/permisos.ts), esto
// es solo para que la UI no le muestre a nadie algo que después
// el servidor le va a rechazar.

import { RolUsuario } from './api'

type Rol = RolUsuario | null | undefined

export function puedeGrabarPorVoz(rol: Rol): boolean {
  return rol !== 'CONTABLE'
}

export function puedeCargarPrecio(rol: Rol): boolean {
  return rol === 'ADMIN' || rol === 'AGRONOMO'
}

export function puedeVerCostos(rol: Rol): boolean {
  return rol === 'ADMIN' || rol === 'AGRONOMO' || rol === 'CONTABLE'
}

export function puedeEditarCampanas(rol: Rol): boolean {
  return rol === 'ADMIN' || rol === 'AGRONOMO'
}

export function puedeVerCampanas(rol: Rol): boolean {
  // Ver campañas implica ver presupuesto/costo -> mismo criterio que Costos
  return puedeVerCostos(rol)
}

export function puedeExportarReportes(rol: Rol): boolean {
  return rol === 'ADMIN' || rol === 'AGRONOMO' || rol === 'CONTABLE'
}

export function puedeGestionarUsuarios(rol: Rol): boolean {
  return rol === 'ADMIN'
}
