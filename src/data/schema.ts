import { FIELD_TYPES, type FieldDef, type FieldType } from '../types'
import { normalize, parseBool, slugify } from '../text'

/**
 * Columnas internas de las pestañas que no son campos editables:
 * `activo` solo existe en Clientes (baja lógica) y `cliente_id` solo en las pestañas de servicios.
 */
export const META_KEYS = {
  id: 'id',
  created: 'creado',
  updated: 'actualizado',
  active: 'activo',
  clientId: 'cliente_id',
} as const
const RESERVED = new Set<string>(Object.values(META_KEYS))

/**
 * Campos que TODOS los servicios comparten (la "clase base"). Se definen en el código
 * (ver entities.ts), así que no se pueden redefinir desde `_campos`.
 */
export const SERVICE_BASE_KEYS = ['fecha', 'resultado'] as const
const RESERVED_SERVICE = new Set<string>([...RESERVED, ...SERVICE_BASE_KEYS])

/** Valor de la columna `entidad` de `_campos` para los campos de la ficha de la clienta. */
export const CLIENT_ENTITY = 'cliente'
const CLIENT_ENTITY_ALIASES = new Set(['clienta', 'clientes', 'clientas'])

/** Encabezados de la pestaña `_campos`, en orden. */
export const SCHEMA_HEADERS = [
  'entidad',
  'clave',
  'etiqueta',
  'tipo',
  'obligatorio',
  'en_lista',
  'filtrable',
  'buscable',
  'opciones',
  'orden',
  'min',
  'max',
  'entero',
] as const

/** Esquema inicial de la ficha de la clienta. */
export const DEFAULT_SCHEMA: FieldDef[] = [
  field('nombre', 'Nombre', 'texto', { required: true, inList: true, searchable: true, order: 1 }),
  field('celular', 'Celular', 'telefono', { inList: true, searchable: true, order: 2 }),
  field('instagram', 'Instagram', 'texto', { searchable: true, order: 3 }),
  field('fecha_de_nacimiento', 'Fecha de nacimiento', 'fecha', { filterable: true, order: 4 }),
  field('datos_importantes', 'Datos importantes', 'texto_largo', { searchable: true, order: 5 }),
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

/** Número opcional de una celda: vacío o ilegible → undefined. */
function optionalNumber(raw: unknown): number | undefined {
  if (raw === null || raw === undefined || String(raw).trim() === '') return undefined
  const n = typeof raw === 'number' ? raw : Number(String(raw).trim().replace(',', '.'))
  return Number.isFinite(n) ? n : undefined
}

/**
 * Convierte las filas de `_campos` (incluido el encabezado) en las definiciones de campo de UNA entidad:
 * `cliente` (o `entidad` vacía) o el tipo de un servicio (`lifting`, `henna`…).
 * Tolera encabezados en cualquier orden, mayúsculas/tildes y filas incompletas.
 * Si la entidad no tiene filas válidas devuelve `fallback`.
 */
export function parseSchema(
  rows: unknown[][] | undefined,
  entity: string = CLIENT_ENTITY,
  fallback: FieldDef[] = DEFAULT_SCHEMA,
): FieldDef[] {
  if (!rows || rows.length < 2) return fallback
  const reserved = entity === CLIENT_ENTITY ? RESERVED : RESERVED_SERVICE
  const header = rows[0].map((h) => slugify(String(h ?? '')))
  const col = (name: string) => header.indexOf(name)
  const get = (row: unknown[], name: string) => {
    const i = col(name)
    return i >= 0 ? row[i] : undefined
  }

  const seen = new Set<string>()
  const fields: FieldDef[] = []
  rows.slice(1).forEach((row, i) => {
    let rowEntity = slugify(String(get(row, 'entidad') ?? '')) || CLIENT_ENTITY
    if (CLIENT_ENTITY_ALIASES.has(rowEntity)) rowEntity = CLIENT_ENTITY
    if (rowEntity !== entity) return
    const label = String(get(row, 'etiqueta') ?? '').trim()
    const key = slugify(String(get(row, 'clave') ?? '')) || slugify(label)
    if (!key || reserved.has(key) || seen.has(key)) return
    seen.add(key)
    const order = Number(get(row, 'orden'))
    const type = parseFieldType(get(row, 'tipo'))
    const def: FieldDef = {
      key,
      label: label || key,
      type,
      required: parseBool(get(row, 'obligatorio')) ?? false,
      inList: parseBool(get(row, 'en_lista')) ?? false,
      filterable: parseBool(get(row, 'filtrable')) ?? false,
      searchable: parseBool(get(row, 'buscable')) ?? isTextual(type),
      options: parseOptions(get(row, 'opciones')),
      order: Number.isFinite(order) && String(get(row, 'orden') ?? '') !== '' ? order : 1000 + i,
    }
    if (type === 'numero') {
      const min = optionalNumber(get(row, 'min'))
      const max = optionalNumber(get(row, 'max'))
      if (min !== undefined) def.min = min
      if (max !== undefined) def.max = max
      if (parseBool(get(row, 'entero'))) def.integer = true
    }
    fields.push(def)
  })
  if (fields.length === 0) return fallback
  return fields.sort((a, b) => a.order - b.order)
}

export function isTextual(type: FieldType): boolean {
  return ['texto', 'texto_largo', 'email', 'telefono', 'seleccion', 'multiseleccion'].includes(type)
}

/** Los campos de una entidad (`cliente` o un tipo de servicio) tal como se escriben en `_campos`. */
export interface SchemaGroup {
  entity: string
  fields: FieldDef[]
}

/** Filas para escribir en `_campos` (encabezado + un campo por fila, de todas las entidades). */
export function schemaToRows(groups: SchemaGroup[]): (string | number)[][] {
  const yn = (b: boolean) => (b ? 'sí' : 'no')
  return [
    [...SCHEMA_HEADERS],
    ...groups.flatMap((g) =>
      g.fields.map((f) => [
        g.entity,
        f.key,
        f.label,
        f.type,
        yn(f.required),
        yn(f.inList),
        yn(f.filterable),
        yn(f.searchable),
        f.options.join(', '),
        f.order,
        f.min ?? '',
        f.max ?? '',
        f.integer ? 'sí' : '',
      ]),
    ),
  ]
}

/** Encabezados esperados en la pestaña Clientes para un esquema dado. */
export function clientHeaders(fields: FieldDef[]): string[] {
  return [META_KEYS.id, ...fields.map((f) => f.key), META_KEYS.active, META_KEYS.created, META_KEYS.updated]
}

/** Encabezados esperados en la pestaña de un tipo de servicio (`fields` incluye los campos base). */
export function serviceHeaders(fields: FieldDef[]): string[] {
  return [META_KEYS.id, META_KEYS.clientId, ...fields.map((f) => f.key), META_KEYS.created, META_KEYS.updated]
}

/**
 * Campos que forman el "nombre visible" de una ficha: los dos primeros campos de texto
 * marcados `en_lista` (con el esquema inicial: solo Nombre).
 */
export function titleFields(fields: FieldDef[]): FieldDef[] {
  const listed = fields.filter((f) => f.inList)
  const texts = listed.filter((f) => f.type === 'texto').slice(0, 2)
  if (texts.length) return texts
  return listed.slice(0, 1).length ? listed.slice(0, 1) : fields.slice(0, 1)
}
