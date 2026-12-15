import type { Client, ClientValues, FieldDef, FieldType, FieldValue, Service, ServiceKey } from '../types'
import { parseBool, slugify } from '../text'
import { META_KEYS, parseOptions } from './schema'

export type Cell = string | number | boolean | null | undefined
export type Row = Cell[]

/** Mapa clave normalizada → índice de columna, a partir de la fila de encabezados. */
export function headerIndex(header: Row): Map<string, number> {
  const map = new Map<string, number>()
  header.forEach((h, i) => {
    const key = slugify(String(h ?? ''))
    if (key && !map.has(key)) map.set(key, i)
  })
  return map
}

/** 'dd/mm/aaaa', 'aaaa-mm-dd' o número de serie de Sheets → 'aaaa-mm-dd' ('' si no se entiende). */
export function parseDate(raw: Cell): string {
  if (raw === null || raw === undefined || raw === '') return ''
  if (typeof raw === 'number') {
    // Número de serie de Sheets (días desde 1899-12-30).
    const ms = Math.round((raw - 25569) * 86400 * 1000)
    const d = new Date(ms)
    return isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10)
  }
  const s = String(raw).trim()
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/)
  if (m) {
    const year = m[3].length === 2 ? `20${m[3]}` : m[3]
    return `${year}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  }
  return ''
}

export function parseNumber(raw: Cell): number | null {
  if (raw === null || raw === undefined || raw === '') return null
  if (typeof raw === 'number') return raw
  // Acepta "1.234,5" y "1234.5"
  let s = String(raw).trim().replace(/\s/g, '')
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.')
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

/** Celda cruda de Sheets → valor normalizado según el tipo del campo. */
export function parseCell(raw: Cell, type: FieldType): FieldValue {
  switch (type) {
    case 'numero':
      return parseNumber(raw)
    case 'fecha':
      return parseDate(raw)
    case 'booleano':
      return parseBool(raw)
    case 'multiseleccion':
      return parseOptions(raw)
    default:
      return raw === null || raw === undefined ? '' : String(raw).trim()
  }
}

/** Valor normalizado → celda para escribir con valueInputOption=RAW. */
export function serializeValue(value: FieldValue, type: FieldType): string | number | boolean {
  if (value === null || value === undefined) return ''
  switch (type) {
    case 'numero':
      return typeof value === 'number' ? value : ''
    case 'booleano':
      return typeof value === 'boolean' ? value : ''
    case 'multiseleccion':
      return Array.isArray(value) ? value.join(', ') : String(value)
    default:
      return String(value)
  }
}

export function emptyValue(type: FieldType): FieldValue {
  switch (type) {
    case 'numero':
    case 'booleano':
      return null
    case 'multiseleccion':
      return []
    default:
      return ''
  }
}

export function isEmpty(value: FieldValue): boolean {
  return value === null || value === '' || (Array.isArray(value) && value.length === 0)
}

/** Lector de celdas por nombre de columna. */
function reader(index: Map<string, number>, row: Row) {
  return (key: string): Cell => {
    const i = index.get(key)
    return i === undefined ? undefined : row[i]
  }
}

function readValues(at: (key: string) => Cell, fields: FieldDef[]): ClientValues {
  const values: ClientValues = {}
  for (const f of fields) values[f.key] = parseCell(at(f.key), f.type)
  return values
}

/** Fila de la pestaña Clientes → objeto Client (id '' si la fila no tiene id). Sin dato en `activo` = activa. */
export function rowToClient(index: Map<string, number>, row: Row, fields: FieldDef[]): Client {
  const at = reader(index, row)
  return {
    id: String(at(META_KEYS.id) ?? '').trim(),
    values: readValues(at, fields),
    createdAt: String(at(META_KEYS.created) ?? ''),
    updatedAt: String(at(META_KEYS.updated) ?? ''),
    active: parseBool(at(META_KEYS.active)) ?? true,
  }
}

/** Fila de la pestaña de un tipo de servicio → objeto Service (id '' si la fila no tiene id). */
export function rowToService(type: ServiceKey, index: Map<string, number>, row: Row, fields: FieldDef[]): Service {
  const at = reader(index, row)
  return {
    id: String(at(META_KEYS.id) ?? '').trim(),
    type,
    clientId: String(at(META_KEYS.clientId) ?? '').trim(),
    values: readValues(at, fields),
    createdAt: String(at(META_KEYS.created) ?? ''),
    updatedAt: String(at(META_KEYS.updated) ?? ''),
  }
}

/** Una fila está vacía si no tiene ningún valor (se ignora al leer). */
export function isBlankRow(row: Row): boolean {
  return row.every((c) => c === null || c === undefined || String(c).trim() === '')
}

interface RowSource {
  id: string
  values: ClientValues
  createdAt: string
  updatedAt: string
}

/**
 * Registro → fila alineada con `header`. `meta` aporta las columnas internas propias de cada pestaña
 * (`activo`, `cliente_id`). Las columnas que no corresponden a ningún campo conocido conservan el valor de
 * `existing`, así no se pierden datos que el admin haya agregado a mano en la hoja.
 */
function toRow(header: Row, rec: RowSource, fields: FieldDef[], meta: Record<string, Cell>, existing: Row): Cell[] {
  const byKey = new Map(fields.map((f) => [f.key, f]))
  return header.map((h, i) => {
    const key = slugify(String(h ?? ''))
    if (key === META_KEYS.id) return rec.id
    if (key === META_KEYS.created) return rec.createdAt
    if (key === META_KEYS.updated) return rec.updatedAt
    if (key in meta) return meta[key]
    const f = byKey.get(key)
    if (f) return serializeValue(rec.values[f.key] ?? emptyValue(f.type), f.type)
    return existing[i] ?? ''
  })
}

/** Una celda a escribir: índice de columna (0-based) y valor. */
export interface CellUpdate {
  col: number
  value: Cell
}

const hasContent = (c: Cell) => String(c ?? '').trim() !== ''

/**
 * Celdas que la app administra de un registro, para ACTUALIZAR una fila existente sin reescribirla entera.
 * Así no se tocan las columnas propias de la admin (fórmulas, formatos, notas) ni se pisa un cambio que otra
 * persona haya hecho en ellas mientras tanto. Si un campo queda vacío pero la celda tenía algo que la app no
 * entiende (por ejemplo "20 min" en un número), se conserva en vez de borrarlo en silencio.
 */
function managedCells(header: Row, rec: RowSource, fields: FieldDef[], meta: Record<string, Cell>, existing: Row): CellUpdate[] {
  const byKey = new Map(fields.map((f) => [f.key, f]))
  const out: CellUpdate[] = []
  header.forEach((h, col) => {
    const key = slugify(String(h ?? ''))
    if (key === META_KEYS.id) return void out.push({ col, value: rec.id })
    if (key === META_KEYS.created) return void out.push({ col, value: rec.createdAt })
    if (key === META_KEYS.updated) return void out.push({ col, value: rec.updatedAt })
    if (key in meta) return void out.push({ col, value: meta[key] })
    const f = byKey.get(key)
    if (!f) return
    const value = serializeValue(rec.values[f.key] ?? emptyValue(f.type), f.type)
    const kept = existing[col]
    if (value === '' && hasContent(kept) && isEmpty(parseCell(kept, f.type))) return // ilegible para la app: no se borra
    out.push({ col, value })
  })
  return out
}

export function clientCellUpdates(header: Row, client: Client, fields: FieldDef[], existing: Row = []): CellUpdate[] {
  return managedCells(header, client, fields, { [META_KEYS.active]: client.active }, existing)
}

export function serviceCellUpdates(header: Row, service: Service, fields: FieldDef[], existing: Row = []): CellUpdate[] {
  return managedCells(header, service, fields, { [META_KEYS.clientId]: service.clientId }, existing)
}

/** Objeto Client → fila de la pestaña Clientes. */
export function clientToRow(header: Row, client: Client, fields: FieldDef[], existing: Row = []): Cell[] {
  return toRow(header, client, fields, { [META_KEYS.active]: client.active }, existing)
}

/** Objeto Service → fila de la pestaña de su tipo. */
export function serviceToRow(header: Row, service: Service, fields: FieldDef[], existing: Row = []): Cell[] {
  return toRow(header, service, fields, { [META_KEYS.clientId]: service.clientId }, existing)
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return 'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36)
}

export function nowIso(): string {
  return new Date().toISOString()
}
