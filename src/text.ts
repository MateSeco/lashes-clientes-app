/** Minúsculas, sin tildes ni espacios extra: para comparar y buscar. */
export function normalize(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/** "Fecha de nacimiento" → "fecha_de_nacimiento" */
export function slugify(value: string): string {
  return normalize(value)
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

const TRUE_WORDS = new Set(['si', 'sí', 'true', 'verdadero', 'x', '1', 'yes', 'y', 's'])
const FALSE_WORDS = new Set(['no', 'false', 'falso', '0', 'n'])

/** Interpreta "sí", "TRUE", "x", 1… Devuelve null si está vacío o no se reconoce. */
export function parseBool(value: unknown): boolean | null {
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') return value !== 0
  const n = normalize(value)
  if (!n) return null
  if (TRUE_WORDS.has(n)) return true
  if (FALSE_WORDS.has(n)) return false
  return null
}

/** Letra de columna de Sheets: 1 → A, 27 → AA */
export function columnLetter(index1: number): string {
  let n = index1
  let s = ''
  while (n > 0) {
    const r = (n - 1) % 26
    s = String.fromCharCode(65 + r) + s
    n = Math.floor((n - 1) / 26)
  }
  return s
}

const COLLATOR = new Intl.Collator('es', { sensitivity: 'base', numeric: true })
export const compareText = (a: string, b: string) => COLLATOR.compare(a, b)
