// backend/src/modules/ia/similitud.ts
//
// Similitud de texto por trigramas (coeficiente de Dice), sin dependencias externas.
// Tolera variaciones de transcripción de voz: mayúsculas, tildes, plurales, typos menores.

function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '') // saca tildes
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function trigramas(texto: string): Set<string> {
  const t = ` ${texto} ` // padding para capturar bordes de palabra
  const set = new Set<string>()
  for (let i = 0; i < t.length - 2; i++) set.add(t.slice(i, i + 3))
  return set
}

// Devuelve un valor entre 0 (nada parecido) y 1 (idéntico)
export function similitud(a: string, b: string): number {
  const na = normalizar(a)
  const nb = normalizar(b)
  if (!na || !nb) return 0
  if (na === nb) return 1

  const tA = trigramas(na)
  const tB = trigramas(nb)
  let interseccion = 0
  for (const tri of tA) if (tB.has(tri)) interseccion++

  return (2 * interseccion) / (tA.size + tB.size)
}

export interface Candidato { id: string; nombre: string; score: number }

export function mejoresCoincidencias<T extends { id: string; nombre: string }>(
  query: string,
  items: T[],
  limite = 5,
): Candidato[] {
  return items
    .map(item => ({ id: item.id, nombre: item.nombre, score: similitud(query, item.nombre) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limite)
}

// Umbrales de decisión — ajustables según cómo se comporte en la práctica
export const UMBRAL_AUTO      = 0.6   // ≥ esto: se auto-selecciona, casi seguro es la misma entidad
export const UMBRAL_SUGERIDO  = 0.35  // ≥ esto: se sugiere pero pidiendo confirmación
// < UMBRAL_SUGERIDO: se ofrece crear una entidad nueva