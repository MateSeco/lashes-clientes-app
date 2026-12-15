import type { Client, ClientValues, FieldDef } from '../types'
import { normalize } from '../text'
import { isEmpty } from './rows'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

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
    if (f.type === 'numero' && (typeof v !== 'number' || !Number.isFinite(v))) errors[f.key] = 'Ingresá un número.'
    if (f.type === 'telefono' && !/^[+\d\s()-]{6,}$/.test(String(v).trim()))
      errors[f.key] = 'Usá solo números, espacios y +.'
  }
  return errors
}

/** Otras fichas con el mismo valor en un campo de tipo email (para avisar duplicados). */
export function findDuplicates(values: ClientValues, fields: FieldDef[], clients: Client[], selfId?: string): string[] {
  const emailFields = fields.filter((f) => f.type === 'email')
  const dups: string[] = []
  for (const f of emailFields) {
    const v = normalize(values[f.key])
    if (!v) continue
    if (clients.some((c) => c.id !== selfId && normalize(c.values[f.key]) === v)) dups.push(f.key)
  }
  return dups
}
