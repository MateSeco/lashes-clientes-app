import type { ClientValues, FieldDef, ValuesRecord } from '../types'
import { normalize } from '../text'
import { isEmpty } from './rows'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

function numberError(v: ClientValues[string], f: FieldDef): string | null {
  if (typeof v !== 'number' || !Number.isFinite(v)) return 'Ingresá un número.'
  if (f.integer && !Number.isInteger(v)) return 'Ingresá un número entero, sin decimales.'
  const { min, max } = f
  if (min !== undefined && max !== undefined && (v < min || v > max)) return `Ingresá un número entre ${min} y ${max}.`
  if (min !== undefined && v < min) return `Tiene que ser ${min} o más.`
  if (max !== undefined && v > max) return `Tiene que ser ${max} o menos.`
  return null
}

/** Devuelve un mensaje por campo con error (objeto vacío = todo bien). */
export function validate(values: ClientValues, fields: FieldDef[]): Record<string, string> {
  const errors: Record<string, string> = {}
  for (const f of fields) {
    const v = values[f.key]
    if (f.required && isEmpty(v)) {
      errors[f.key] = 'Este dato es obligatorio.'
      continue
    }
    if (isEmpty(v)) continue
    if (f.type === 'email' && !EMAIL_RE.test(String(v).trim())) errors[f.key] = 'El email no parece válido.'
    if (f.type === 'numero') {
      const err = numberError(v, f)
      if (err) errors[f.key] = err
    }
    if (f.type === 'telefono' && !/^[+\d\s()-]{6,}$/.test(String(v).trim()))
      errors[f.key] = 'Usá solo números, espacios y +.'
  }
  return errors
}

/** Otras fichas con el mismo valor en un campo de tipo email (para avisar duplicados). */
export function findDuplicates(values: ClientValues, fields: FieldDef[], clients: ValuesRecord[], selfId?: string): string[] {
  const emailFields = fields.filter((f) => f.type === 'email')
  const dups: string[] = []
  for (const f of emailFields) {
    const v = normalize(values[f.key])
    if (!v) continue
    if (clients.some((c) => c.id !== selfId && normalize(c.values[f.key]) === v)) dups.push(f.key)
  }
  return dups
}
