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
  /** Ocupa toda la fila en el formulario (solo lo usan campos definidos en el código). */
  wide?: boolean
  /** Solo para `numero`: límites y si admite únicamente enteros. */
  min?: number
  max?: number
  integer?: boolean
}

/**
 * Valor normalizado de un campo:
 * texto/email/telefono/seleccion/texto_largo → string, fecha → 'YYYY-MM-DD' o '',
 * numero → number | null, booleano → boolean | null, multiseleccion → string[].
 */
export type FieldValue = string | number | boolean | string[] | null

export type ClientValues = Record<string, FieldValue>

/** Lo mínimo que comparten fichas y servicios: un id y sus valores. */
export interface ValuesRecord {
  id: string
  values: ClientValues
}

export interface Client extends ValuesRecord {
  createdAt: string
  updatedAt: string
  /** Baja lógica: una clienta inactiva no se borra, solo deja de aparecer en la lista. */
  active: boolean
}

/** Tipos de servicio. Cada uno vive en su propia pestaña de la hoja. */
export const SERVICE_KEYS = ['lifting', 'laminado', 'henna', 'alisado', 'micropigmentacion'] as const
export type ServiceKey = (typeof SERVICE_KEYS)[number]

/** Un servicio realizado a una clienta. El id es incremental por tipo (LIF-0001, LAM-0001…). */
export interface Service extends ValuesRecord {
  type: ServiceKey
  clientId: string
  createdAt: string
  updatedAt: string
}

export type Role = 'admin' | 'lector'

/** Rol que figura en `_usuarios`. El `desarrollador` es un admin que además puede abrir la hoja; solo se asigna en la hoja. */
export type UserRole = Role | 'desarrollador'

export interface UserEntry {
  email: string
  role: UserRole
}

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
