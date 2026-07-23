// backend/src/utils/telefono.ts
//
// Normaliza numeros de telefono argentinos para que no importe como
// los escriba el usuario -- el objetivo es que el usuario solo tenga
// que ingresar "caracteristica y numero" (ej: 3576525212), sin 0, sin
// 15 y sin +54/549. El numero se guarda siempre en formato canonico
// WhatsApp: 549 + caracteristica + numero.
//
// Ejemplos que deberian dar el mismo resultado (549XXXXXXXXXX):
//   "3576525212"        -> "5493576525212"
//   "03576525212"       -> "5493576525212"  (con 0 de larga distancia)
//   "+5493576525212"    -> "5493576525212"  (ya en formato completo)
//   "5493576525212"     -> "5493576525212"  (ya en formato completo)

export function normalizarTelefono(input: string): string | null {
  let digitos = input.replace(/\D/g, '') // dejar solo numeros

  if (!digitos) return null

  // Sacar el "54" de codigo de pais si esta presente
  if (digitos.startsWith('54')) {
    digitos = digitos.slice(2)
  }

  // Sacar el "9" de celular internacional si quedo despues del 54
  if (digitos.startsWith('9')) {
    digitos = digitos.slice(1)
  }

  // Sacar el "0" de larga distancia nacional si el usuario lo puso
  if (digitos.startsWith('0')) {
    digitos = digitos.slice(1)
  }

  // Lo que queda debe ser "caracteristica + numero": en Argentina son
  // 10 digitos en total (area de 2 a 4 digitos + numero de 6 a 8).
  // Si no da 10, probablemente el usuario puso el "15" de celular
  // nacional (que no le pedimos) o le faltan/sobran digitos.
  if (digitos.length !== 10) {
    return null
  }

  return `549${digitos}`
}

// Mensaje de error listo para devolver en la respuesta HTTP cuando
// la normalizacion falla, para no repetir el texto en cada endpoint.
export const ERROR_TELEFONO_INVALIDO =
  'Ingresá tu característica y número, sin 0 y sin 15 (ej: 3576525212). Si el numero no te cierra en 10 dígitos, revisá que no hayas puesto de más.'
