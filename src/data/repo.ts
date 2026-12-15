import type { Client, ClientValues, FieldDef, Role, Service, ServiceKey, UserEntry } from '../types'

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
  /** Cuentas que figuran en `_usuarios`. */
  users: UserEntry[]
  /** Solo el desarrollador ve el enlace para abrir la hoja en Google Sheets (rol `desarrollador` en `_usuarios`). */
  canOpenSheet: boolean
  /** Faltan las pestañas principales o sus encabezados, o todavía nadie figura como admin. */
  needsSetup: boolean
  pending: PendingSync
}

/** Fuente de datos (hoy, Google Sheets). */
export interface DataRepo {
  load(): Promise<LoadResult>

  create(values: ClientValues): Promise<Client>
  update(id: string, values: ClientValues): Promise<Client>
  /** Baja y alta lógicas: la fila nunca se borra, solo cambia la columna `activo`. */
  setActive(id: string, active: boolean): Promise<Client>

  createService(type: ServiceKey, clientId: string, values: ClientValues): Promise<Service>
  updateService(type: ServiceKey, id: string, values: ClientValues): Promise<Service>
  removeService(type: ServiceKey, id: string): Promise<void>

  /**
   * Administra la pestaña `_usuarios`, que decide qué botones ve cada cuenta. No cambia quién puede abrir la hoja: eso lo
   * decide Google Drive (Compartir).
   */
  addUser(email: string, role: 'admin' | 'lector'): Promise<void>
  setUserRole(email: string, role: 'admin' | 'lector'): Promise<void>
  removeUser(email: string): Promise<void>

  /** Crea pestañas/columnas faltantes, asigna ids y registra a quien la ejecuta como admin si no hay ninguno. */
  sync(): Promise<void>
  /** URL para abrir la hoja (solo Sheets). */
  readonly sheetUrl?: string
}

export const TEMP_ID_PREFIX = 'fila-'
export const hasPending = (p: PendingSync) =>
  p.missingSheets.length > 0 || p.missingColumns.length > 0 || p.rowsWithoutId > 0
