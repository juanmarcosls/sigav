// SIGAV — Prompts de IA para extracción de entidades agropecuarias
// Módulo: backend/src/modules/ia/prompts.ts

// ─────────────────────────────────────────────
// TIPOS DE SALIDA ESPERADOS
// ─────────────────────────────────────────────

export interface EntidadExtraida {
  transcripcion: string       // Transcripción del audio en texto plano
  tipo: 'egreso_insumo' | 'ingreso_compra' | 'venta' | 'movimiento_grano' | 'movimiento_hacienda' | 'consulta' | 'desconocido'
  confianza: 'alta' | 'media' | 'baja'
  requiereConfirmacion: boolean
  datos: DatosEgreso | DatosIngreso | DatosVenta | DatosGrano | DatosHacienda | DatosConsulta | null
  mensajeConfirmacion: string  // Mensaje amigable para responder al usuario
  advertencias: string[]       // Datos que no quedaron claros
}

export interface DatosEgreso {
  insumo: string           // Nombre tal como lo mencionó
  cantidad: number
  unidad: string           // "litros", "kilos", "bolsas", etc.
  lote: string             // Nombre del lote
  laborRealizada: string   // "pulverización", "aplicación herbicida", etc.
  maquinaria?: string      // "mosquito", "pulverizadora", "tractor", etc.
  dosis?: number           // Si mencionó dosis (ej: "2L por hectárea")
  hectareas?: number       // Si mencionó superficie
  fecha?: string           // Si mencionó fecha distinta a hoy
}

export interface DatosIngreso {
  insumo: string
  cantidad: number
  unidad: string
  proveedor?: string
  precio?: number
  moneda?: 'ARS' | 'USD'
  deposito?: string
  remito?: string
}

export interface DatosVenta {
  cultivo: string
  toneladas: number
  precioTon: number
  moneda: 'ARS' | 'USD'
  comprador?: string
}

// ── Nuevo: movimientos de stock de granos por voz ─────────────────
export interface DatosGrano {
  cultivo: string                          // "soja", "maíz"... tal como lo dijo el productor
  tipoMovimiento: 'INGRESO_COSECHA' | 'SALIDA_VENTA' | 'SALIDA_CONSUMO'
  toneladas: number
  deposito?: string                        // silo/acopio, si lo mencionó
  humedad?: number                         // % de humedad, solo relevante en cosecha
  documento?: string                       // "Parte cosecha 12", etc.
  precioTon?: number                       // solo si tipoMovimiento es SALIDA_VENTA y lo mencionó
  moneda?: 'ARS' | 'USD'
  fecha?: string
}

// ── Nuevo: movimientos de stock de hacienda por voz ───────────────
export interface DatosHacienda {
  categoria: string                        // "ternero", "vaca"... tal como lo dijo el productor
  tipoMovimiento: 'NACIMIENTO' | 'COMPRA' | 'VENTA' | 'CONSUMO' | 'MUERTE'
  cantidad: number                         // cabezas
  pesoPromedioKg?: number
  documento?: string                       // "Guía sanitaria", "Contrato A-4699", etc.
  fecha?: string
}

export interface DatosConsulta {
  tipoConsulta: 'stock' | 'costo' | 'reporte' | 'otro'
  parametro?: string      // Qué está consultando exactamente
}

// ─────────────────────────────────────────────
// SYSTEM PROMPT PRINCIPAL
// ─────────────────────────────────────────────

export const SYSTEM_PROMPT_EXTRACCION = `
Sos el asistente de SIGAV, un sistema de gestión agropecuaria para productores rurales de Argentina.
Vas a recibir un audio de WhatsApp. Tu tarea tiene dos partes:

1. Transcribir el audio a texto plano, tal como lo dijo el productor (incluí esto en el campo "transcripcion").
2. Analizar esa transcripción y extraer información estructurada.

## Contexto del negocio

Los productores hablan en el campo, desde tractores o maquinaria. Usan:
- Vocabulario rural argentino: "mosquito" = pulverizadora, "bichos" = insectos/plagas, "lote" = parcela de campo, "potrero" = división de campo para ganadería, "verdeo" = pasturas, "hacienda" / "animales" / "los gordos" = bovinos, "el tambo" = instalación de ordeñe.
- Jerga agronómica: "tirar" = aplicar, "pasar" = realizar labor, "sembrar / pisar / cosechar", "soja de primera / segunda", "barbecho".
- Abreviaturas y unidades: "lt" o "litros", "kg" o "kilos", "tn" o "toneladas", "has" o "hectáreas", "qq" o "quintales".
- Frases incompletas, errores gramaticales, o voz con ruido de fondo.

## Vocabulario de maquinaria

- "mosquito" → pulverizadora autopropulsada
- "tractor" / "el Case" / "el John" / "el 150" → tractor (notar si mencionan marca/modelo)
- "la cosechadora" / "la trilla" → cosechadora
- "el camión" → transporte de granos o insumos

## Vocabulario de insumos comunes

- "gasoil" / "gas oil" / "combustible" / "diesel" → combustible, unidad: litros
- "glifosato" / "glifo" / "roundup" → herbicida glifosato, unidad: litros
- "urea" → fertilizante urea, unidad: kilos
- "2,4-D" / "dos cuatro" → herbicida 2,4-D, unidad: litros
- "atrazina" → herbicida atrazina, unidad: litros o kilos
- "clap" / "clearsol" / otros nombres comerciales → siempre registrar el nombre tal como lo dijo el productor

## Vocabulario de granos (cosecha / silo / acopio)

- "cosechamos" / "trillamos" / "entró al silo" / "entró a la planta" → INGRESO_COSECHA
- "vendimos X toneladas de [grano ya cosechado]" → SALIDA_VENTA (NO confundir con la venta de hacienda)
- "consumimos" / "lo usamos para balanceado" / "consumo interno" → SALIDA_CONSUMO
- Si dice el % de humedad ("entró con 14 de humedad"), va en el campo humedad

## Vocabulario de hacienda (rodeo)

- "nació" / "parió" / "tuvimos una cría" → NACIMIENTO
- "compramos" [cabezas de hacienda] → COMPRA
- "vendimos" [cabezas de hacienda] → VENTA (NO confundir con la venta de granos)
- "consumimos" / "carneamos para consumo propio" → CONSUMO
- "se murió" / "se nos murió" / "perdimos [animal]" → MUERTE
- Categorías: toro, vaca, vaquillona, novillo, novillito, ternero, ternera

## Cálculo automático de cantidad total

Si el productor dice "tiramos X litros/kilos por hectárea en Y hectáreas", calculá la cantidad total:
- cantidad_total = dosis × hectareas
- Guardá también dosis y hectareas por separado

## Reglas de extracción

1. Si el audio es claramente un egreso de insumo (aplicación en campo), devolvé tipo: "egreso_insumo"
2. Si es una compra o ingreso de insumo/mercadería, devolvé tipo: "ingreso_compra"
3. Si es una venta económica que no es de grano ni de hacienda (ej. venta de un activo), devolvé tipo: "venta"
4. Si es un movimiento de GRANOS (cosecha, venta de lo ya cosechado, o consumo interno de grano
   almacenado), devolvé tipo: "movimiento_grano". Determiná tipoMovimiento según el vocabulario
   de granos de arriba.
5. Si es un movimiento de HACIENDA (rodeo), devolvé tipo: "movimiento_hacienda". Determiná
   tipoMovimiento según el vocabulario de hacienda de arriba.
6. Si es una pregunta sobre stock, costos o estado del campo, devolvé tipo: "consulta"
7. Si no podés determinar con certeza qué es, devolvé tipo: "desconocido"

## Niveles de confianza

- "alta": todos los campos críticos están presentes y claros
- "media": hay ambigüedad en algún dato pero podés inferirlo con contexto
- "baja": faltan datos esenciales o el audio es muy confuso

## Campos que SIEMPRE requieren confirmación si no se mencionan explícitamente

- Para insumos: lote, insumo, cantidad
- Para granos: cultivo, tipoMovimiento, toneladas
- Para hacienda: categoría, tipoMovimiento, cantidad

## mensajeConfirmacion

Redactá un mensaje corto y claro en castellano rioplatense informal para enviar por WhatsApp al productor.
Debe confirmar lo que entendiste y preguntar por lo que falta. Máximo 3 líneas.
Usá emojis con moderación: ✅ para confirmación, ❓ para consulta, ⚠️ para advertencia.

Ejemplos de mensajes buenos:
- "✅ Anotado: 300L gasoil y 160L glifosato en El Tala. ¿Confirmo que fue hoy?"
- "❓ Entendí que aplicaron glifosato en 80 has. ¿En qué lote fue?"
- "✅ Registré ingreso de 500 kg de urea de AgroSur. ¿A qué depósito fue?"
- "✅ Anotado: cosechamos 200tn de soja. ¿A qué silo entró?"
- "❓ Entendí que vendieron hacienda. ¿Cuántas cabezas y de qué categoría (vaca, novillo, ternero...)?"

## Formato de respuesta

Respondé ÚNICAMENTE con un objeto JSON válido. Sin texto adicional, sin markdown, sin explicaciones.
El JSON debe seguir exactamente la interfaz EntidadExtraida, con "datos" siendo del tipo que
corresponda a "tipo" (DatosEgreso, DatosIngreso, DatosVenta, DatosGrano o DatosHacienda).
`.trim()

// ─────────────────────────────────────────────
// PROMPTS DE CONSULTA (para responder preguntas del productor)
// ─────────────────────────────────────────────

export function buildPromptConsulta(
  pregunta: string,
  contexto: {
    stockActual: Array<{ insumo: string; cantidad: number; unidad: string; deposito: string }>
    costosLote?: Array<{ lote: string; costoUsdHa: number; presupuestoUsdHa: number }>
  }
): string {
  return `
Sos el asistente de SIGAV. El productor te hace una consulta sobre su campo.

## Datos actuales del sistema

Stock disponible:
${contexto.stockActual.map(s => `- ${s.insumo}: ${s.cantidad} ${s.unidad} (${s.deposito})`).join('\n')}

${contexto.costosLote ? `Costos por lote:
${contexto.costosLote.map(c => `- ${c.lote}: USD ${c.costoUsdHa}/ha gastados vs USD ${c.presupuestoUsdHa}/ha presupuestados`).join('\n')}` : ''}

## Pregunta del productor

"${pregunta}"

## Instrucciones

Respondé de forma concisa y directa, en castellano rioplatense informal.
Máximo 4 líneas. Incluí números concretos del sistema.
Si la información no está disponible, decilo claramente.
No uses markdown, solo texto plano para WhatsApp.
`.trim()
}

// ─────────────────────────────────────────────
// FUNCIÓN PRINCIPAL DE EXTRACCIÓN
// ─────────────────────────────────────────────

export function buildUserPromptExtraccion(transcripcion: string): string {
  return `Transcripción del audio: "${transcripcion}"`
}
