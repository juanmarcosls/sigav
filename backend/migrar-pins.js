// backend/migrar-pins.js
//
// Script de un solo uso: hashea con bcrypt cualquier PIN que todavia
// este guardado en texto plano en la base (de antes de este cambio).
// Los PINs ya hasheados (empiezan con $2a$ o $2b$) se dejan como estan.
//
// Uso (parado en backend/):
//   $env:DATABASE_URL="tu_connection_string_de_render"
//   node migrar-pins.js
//
// Se puede borrar despues de correrlo una vez.

const { PrismaClient } = require('@prisma/client')
const bcrypt = require('bcrypt')

const prisma = new PrismaClient()
const SALT_ROUNDS = 10

function yaEstaHasheado(pin) {
  return typeof pin === 'string' && (pin.startsWith('$2a$') || pin.startsWith('$2b$') || pin.startsWith('$2y$'))
}

async function main() {
  const usuarios = await prisma.usuario.findMany({
    select: { id: true, nombre: true, telefono: true, pin: true },
  })

  let migrados = 0
  let sinPin = 0
  let yaOk = 0

  for (const u of usuarios) {
    if (!u.pin) {
      sinPin++
      continue // sin PIN todavia -> se fija solo, hasheado, en el primer login
    }
    if (yaEstaHasheado(u.pin)) {
      yaOk++
      continue
    }

    const pinHasheado = await bcrypt.hash(u.pin, SALT_ROUNDS)
    await prisma.usuario.update({ where: { id: u.id }, data: { pin: pinHasheado } })
    console.log(`Migrado: ${u.nombre} (${u.telefono})`)
    migrados++
  }

  console.log(`\nResumen: ${migrados} migrados, ${yaOk} ya estaban ok, ${sinPin} sin PIN todavia.`)
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect())
