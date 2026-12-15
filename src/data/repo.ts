import type { Client, ClientValues, FieldDef, Role } from '../types'

export interface PendingSync {
  missingSheets: string[]
  missingColumns: string[]
  rowsWithoutId: number
}

export interface LoadResult {
  fields: FieldDef[]
  clients: Client[]
  role: Role
  /** Faltan pestañas o encabezados, o todavía nadie figura como admin. */
  needsSetup: boolean
  pending: PendingSync
}

/** Fuente de datos: Google Sheets o datos de prueba (modo demo). */
export interface DataRepo {
  readonly kind: 'sheets' | 'demo'
  load(): Promise<LoadResult>
  create(values: ClientValues): Promise<Client>
  update(id: string, values: ClientValues): Promise<Client>
  remove(id: string): Promise<void>
  /** Crea pestañas/columnas faltantes, asigna ids y registra a quien la ejecuta como admin si no hay ninguno. */
  sync(): Promise<void>
  /** URL para abrir la hoja (solo Sheets). */
  readonly sheetUrl?: string
}

export const TEMP_ID_PREFIX = 'fila-'
export const hasPending = (p: PendingSync) =>
  p.missingSheets.length > 0 || p.missingColumns.length > 0 || p.rowsWithoutId > 0
