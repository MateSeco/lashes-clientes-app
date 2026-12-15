export const FIELD_TYPES = [
  'texto',
  'texto_largo',
  'email',
  'telefono',
  'numero',
  'fecha',
  'seleccion',
  'multiseleccion',
  'booleano',
] as const

export type FieldType = (typeof FIELD_TYPES)[number]

/** Definición de un campo, leída de la pestaña `_campos`. */
export interface FieldDef {
  key: string
  label: string
  type: FieldType
  required: boolean
  inList: boolean
  filterable: boolean
  searchable: boolean
  options: string[]
  order: number
}

/**
 * Valor normalizado de un campo:
 * texto/email/telefono/seleccion/texto_largo → string, fecha → 'YYYY-MM-DD' o '',
 * numero → number | null, booleano → boolean | null, multiseleccion → string[].
 */
export type FieldValue = string | number | boolean | string[] | null

export type ClientValues = Record<string, FieldValue>

export interface Client {
  id: string
  values: ClientValues
  createdAt: string
  updatedAt: string
}

export type Role = 'admin' | 'lector'

/** Estado de un filtro según el tipo de campo. */
export type FilterValue =
  | { kind: 'contains'; text: string }
  | { kind: 'options'; values: string[] }
  | { kind: 'range'; min: string; max: string }
  | { kind: 'bool'; value: boolean | null }

export type Filters = Record<string, FilterValue>

export interface SortState {
  key: string
  dir: 'asc' | 'desc'
}
