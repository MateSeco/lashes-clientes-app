import { FIELD_TYPES, type FieldDef, type FieldType } from '../types'
import { normalize, parseBool, slugify } from '../text'

/** Columnas internas de la pestaña Clientes que no son campos editables. */
export const META_KEYS = { id: 'id', created: 'creado', updated: 'actualizado' } as const
const RESERVED = new Set<string>(Object.values(META_KEYS))

/** Encabezados de la pestaña `_campos`, en orden. */
export const SCHEMA_HEADERS = [
  'clave',
  'etiqueta',
  'tipo',
  'obligatorio',
  'en_lista',
  'filtrable',
  'buscable',
  'opciones',
  'orden',
] as const

/** Esquema inicial acordado: Nombre, Apellido, Email. */
export const DEFAULT_SCHEMA: FieldDef[] = [
  field('nombre', 'Nombre', 'texto', { required: true, inList: true, searchable: true, order: 1 }),
  field('apellido', 'Apellido', 'texto', { required: true, inList: true, searchable: true, order: 2 }),
  field('email', 'Email', 'email', { inList: true, searchable: true, order: 3 }),
]

export function field(
  key: string,
  label: string,
  type: FieldType,
  opts: Partial<Omit<FieldDef, 'key' | 'label' | 'type'>> = {},
): FieldDef {
  return {
    key,
    label,
    type,
    required: false,
    inList: false,
    filterable: false,
    searchable: false,
    options: [],
    order: 0,
    ...opts,
  }
}

const TYPE_ALIASES: Record<string, FieldType> = {
  text: 'texto',
  string: 'texto',
  textarea: 'texto_largo',
  'texto largo': 'texto_largo',
  nota: 'texto_largo',
  notas: 'texto_largo',
  mail: 'email',
  correo: 'email',
  phone: 'telefono',
  tel: 'telefono',
  celular: 'telefono',
  number: 'numero',
  numerico: 'numero',
  date: 'fecha',
  select: 'seleccion',
  lista: 'seleccion',
  opcion: 'seleccion',
  multiselect: 'multiseleccion',
  'seleccion multiple': 'multiseleccion',
  etiquetas: 'multiseleccion',
  boolean: 'booleano',
  bool: 'booleano',
  'si/no': 'booleano',
  check: 'booleano',
}

export function parseFieldType(raw: unknown): FieldType {
  const n = normalize(raw)
  const asKey = n.replace(/\s+/g, '_')
  if ((FIELD_TYPES as readonly string[]).includes(asKey)) return asKey as FieldType
  return TYPE_ALIASES[n] ?? 'texto'
}

export function parseOptions(raw: unknown): string[] {
  return String(raw ?? '')
    .split(/[,;\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
}

/**
 * Convierte las filas de `_campos` (incluido el encabezado) en definiciones de campo.
 * Tolera encabezados en cualquier orden, mayúsculas/tildes y filas incompletas.
 * Si no hay filas válidas devuelve el esquema por defecto.
 */
export function parseSchema(rows: unknown[][] | undefined): FieldDef[] {
  if (!rows || rows.length < 2) return DEFAULT_SCHEMA
  const header = rows[0].map((h) => slugify(String(h ?? '')))
  const col = (name: string) => header.indexOf(name)
  const get = (row: unknown[], name: string) => {
    const i = col(name)
    return i >= 0 ? row[i] : undefined
  }

  const seen = new Set<string>()
  const fields: FieldDef[] = []
  rows.slice(1).forEach((row, i) => {
    const label = String(get(row, 'etiqueta') ?? '').trim()
    const key = slugify(String(get(row, 'clave') ?? '')) || slugify(label)
    if (!key || RESERVED.has(key) || seen.has(key)) return
    seen.add(key)
    const order = Number(get(row, 'orden'))
    const type = parseFieldType(get(row, 'tipo'))
    fields.push({
      key,
      label: label || key,
      type,
      required: parseBool(get(row, 'obligatorio')) ?? false,
      inList: parseBool(get(row, 'en_lista')) ?? false,
      filterable: parseBool(get(row, 'filtrable')) ?? false,
      searchable: parseBool(get(row, 'buscable')) ?? isTextual(type),
      options: parseOptions(get(row, 'opciones')),
      order: Number.isFinite(order) && String(get(row, 'orden') ?? '') !== '' ? order : 1000 + i,
    })
  })
  if (fields.length === 0) return DEFAULT_SCHEMA
  return fields.sort((a, b) => a.order - b.order)
}

export function isTextual(type: FieldType): boolean {
  return ['texto', 'texto_largo', 'email', 'telefono', 'seleccion', 'multiseleccion'].includes(type)
}

/** Filas para escribir en `_campos` (encabezado + un campo por fila). */
export function schemaToRows(fields: FieldDef[]): (string | number)[][] {
  const yn = (b: boolean) => (b ? 'sí' : 'no')
  return [
    [...SCHEMA_HEADERS],
    ...fields.map((f) => [
      f.key,
      f.label,
      f.type,
      yn(f.required),
      yn(f.inList),
      yn(f.filterable),
      yn(f.searchable),
      f.options.join(', '),
      f.order,
    ]),
  ]
}

/** Encabezados esperados en la pestaña Clientes para un esquema dado. */
export function clientHeaders(fields: FieldDef[]): string[] {
  return [META_KEYS.id, ...fields.map((f) => f.key), META_KEYS.created, META_KEYS.updated]
}

/**
 * Campos que forman el "nombre visible" de una ficha: los dos primeros campos de texto
 * marcados `en_lista` (con el esquema inicial: Nombre + Apellido).
 */
export function titleFields(fields: FieldDef[]): FieldDef[] {
  const listed = fields.filter((f) => f.inList)
  const texts = listed.filter((f) => f.type === 'texto').slice(0, 2)
  if (texts.length) return texts
  return listed.slice(0, 1).length ? listed.slice(0, 1) : fields.slice(0, 1)
}
