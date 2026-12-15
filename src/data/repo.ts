import type { Client, ClientValues, FieldDef, Role, Service, ServiceKey } from '../types'

export interface PendingSync {
  missingSheets: string[]
  missingColumns: string[]
  rowsWithoutId: number
}

export interface LoadResult {
  /** Campos de la ficha de la clienta. */
  fields: FieldDef[]
  clients: Client[]
  /** Campos de cada tipo de servicio, con los campos base (fecha y resultado) ya incluidos. */
  serviceSchemas: Record<ServiceKey, FieldDef[]>
  services: Service[]
  role: Role
  /** Faltan las pestañas principales o sus encabezados, o todavía nadie figura como admin. */
  needsSetup: boolean
  pending: PendingSync
}

/** Fuente de datos: Google Sheets o datos de prueba (modo demo). */
export interface DataRepo {
  readonly kind: 'sheets' | 'demo'
  load(): Promise<LoadResult>

  create(values: ClientValues): Promise<Client>
  update(id: string, values: ClientValues): Promise<Client>
  /** Baja y alta lógicas: la fila nunca se borra, solo cambia la columna `activo`. */
  setActive(id: string, active: boolean): Promise<Client>

  createService(type: ServiceKey, clientId: string, values: ClientValues): Promise<Service>
  updateService(type: ServiceKey, id: string, values: ClientValues): Promise<Service>
  removeService(type: ServiceKey, id: string): Promise<void>

  /** Crea pestañas/columnas faltantes, asigna ids y registra a quien la ejecuta como admin si no hay ninguno. */
  sync(): Promise<void>
  /** URL para abrir la hoja (solo Sheets). */
  readonly sheetUrl?: string
}

export const TEMP_ID_PREFIX = 'fila-'
export const hasPending = (p: PendingSync) =>
  p.missingSheets.length > 0 || p.missingColumns.length > 0 || p.rowsWithoutId > 0
