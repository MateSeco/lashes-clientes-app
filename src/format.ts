import type { Client, FieldDef } from './types'
import { valueToText } from './search/filter'

const LOCALE = 'es-UY'

export function formatDate(iso: string): string {
  if (!iso) return ''
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return iso
  return new Date(y, m - 1, d).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' })
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso)
  if (!iso || isNaN(d.getTime())) return ''
  return d.toLocaleString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

/** Hoy en formato aaaa-mm-dd según la hora local (toISOString usaría UTC y de noche daría el día siguiente). */
export function todayIso(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** "1 clienta" / "2 clientas". */
export function pluralize(n: number, singular: string, plural: string): string {
  return `${n} ${n === 1 ? singular : plural}`
}

export function formatNumber(n: number): string {
  return n.toLocaleString(LOCALE)
}

/** "Ana", "Pérez" → "Ana Pérez" (con los campos que forman el nombre visible). */
export function displayName(client: Client, title: FieldDef[]): string {
  const s = title.map((f) => valueToText(client.values[f.key]).trim()).filter(Boolean).join(' ')
  return s || 'Sin nombre'
}

export function initials(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean)
  const letters = parts.length > 1 ? [parts[0][0], parts[parts.length - 1][0]] : [parts[0]?.[0] ?? '?']
  return letters.join('').toUpperCase()
}
