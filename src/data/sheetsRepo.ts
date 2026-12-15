import type { Client, ClientValues, FieldDef } from '../types'
import { columnLetter } from '../text'
import { config } from '../config'
import { AppError } from './errors'
import { DEFAULT_SCHEMA, META_KEYS, clientHeaders, parseSchema, schemaToRows } from './schema'
import { USERS_HEADERS, hasAnyAdmin, parseUsers, resolveRole } from './roles'
import { clientToRow, headerIndex, isBlankRow, newId, nowIso, rowToClient, type Row } from './rows'
import { a1, SheetsClient, type SheetInfo } from './sheetsClient'
import { TEMP_ID_PREFIX, type DataRepo, type LoadResult } from './repo'

const S = config.sheets
const TABS: string[] = [S.clients, S.fields, S.users]

/** Fuente de datos real: la Google Sheet compartida por la admin. */
export class SheetsRepo implements DataRepo {
  readonly kind = 'sheets' as const
  private api: SheetsClient
  private fields: FieldDef[] = DEFAULT_SCHEMA

  constructor(
    private spreadsheetId: string,
    getToken: () => string,
    private getEmail: () => string,
  ) {
    this.api = new SheetsClient(spreadsheetId, getToken)
  }

  get sheetUrl() {
    return `https://docs.google.com/spreadsheets/d/${this.spreadsheetId}/edit`
  }

  async load(): Promise<LoadResult> {
    const sheets = await this.api.getSheets()
    const titles = new Set(sheets.map((s) => s.title))
    const wanted = [S.fields, S.clients, S.users]
    const present = wanted.filter((t) => titles.has(t))
    const values = await this.api.batchGet(present.map((t) => a1(t)))
    const byTitle = new Map(present.map((t, i) => [t, values[i]]))

    const fields = parseSchema(byTitle.get(S.fields))
    this.fields = fields
    const users = parseUsers(byTitle.get(S.users))
    const role = resolveRole(this.getEmail(), users)

    const rows = byTitle.get(S.clients) ?? []
    const header = rows[0] ?? []
    const index = headerIndex(header)
    const missingColumns = clientHeaders(fields).filter((k) => !index.has(k))

    let rowsWithoutId = 0
    const clients: Client[] = []
    rows.slice(1).forEach((row, i) => {
      if (isBlankRow(row)) return
      const c = rowToClient(index, row, fields)
      if (!c.id) {
        rowsWithoutId++
        c.id = `${TEMP_ID_PREFIX}${i + 2}` // provisorio hasta sincronizar
      }
      clients.push(c)
    })

    const missingSheets = wanted.filter((t) => !titles.has(t))
    return {
      fields,
      clients,
      role,
      needsSetup: missingSheets.length > 0 || header.length === 0 || !hasAnyAdmin(users),
      pending: { missingSheets, missingColumns, rowsWithoutId },
    }
  }

  /** Lee la pestaña Clientes completa (200 filas: es liviano) para ubicar filas por id. */
  private async readClients(): Promise<{ header: Row; rows: Row[] }> {
    const rows = await this.api.get(a1(S.clients))
    const header = rows[0] ?? []
    if (!headerIndex(header).has(META_KEYS.id))
      throw new AppError('needs_sync', 'La hoja necesita sincronizarse antes de editar.')
    return { header, rows }
  }

  private findRow(header: Row, rows: Row[], id: string): number {
    if (id.startsWith(TEMP_ID_PREFIX))
      throw new AppError('needs_sync', 'Esta ficha todavía no tiene id. Sincronizá la hoja y probá de nuevo.')
    const col = headerIndex(header).get(META_KEYS.id)!
    const i = rows.findIndex((r, n) => n > 0 && String(r[col] ?? '').trim() === id)
    if (i < 0) throw new AppError('conflict', 'La ficha ya no existe en la hoja. Actualizá la lista.')
    return i // índice 0-based dentro de rows (fila de Sheets = i + 1)
  }

  async create(values: ClientValues): Promise<Client> {
    const header = (await this.api.get(a1(S.clients, '1:1')))[0] ?? []
    if (!headerIndex(header).has(META_KEYS.id))
      throw new AppError('needs_sync', 'La hoja necesita sincronizarse antes de agregar fichas.')
    const now = nowIso()
    const client: Client = { id: newId(), values, createdAt: now, updatedAt: now }
    await this.api.append(a1(S.clients, 'A1'), [clientToRow(header, client, this.fields)])
    return client
  }

  async update(id: string, values: ClientValues): Promise<Client> {
    const { header, rows } = await this.readClients()
    const i = this.findRow(header, rows, id)
    const existing = rowToClient(headerIndex(header), rows[i], this.fields)
    const client: Client = { id, values, createdAt: existing.createdAt, updatedAt: nowIso() }
    const row = clientToRow(header, client, this.fields, rows[i])
    const range = a1(S.clients, `A${i + 1}:${columnLetter(header.length)}${i + 1}`)
    await this.api.update(range, [row])
    return client
  }

  async remove(id: string): Promise<void> {
    const { header, rows } = await this.readClients()
    const i = this.findRow(header, rows, id)
    const sheet = await this.sheetInfo(S.clients)
    await this.api.batchUpdate([
      { deleteDimension: { range: { sheetId: sheet.sheetId, dimension: 'ROWS', startIndex: i, endIndex: i + 1 } } },
    ])
  }

  private async sheetInfo(title: string): Promise<SheetInfo> {
    const s = (await this.api.getSheets()).find((x) => x.title === title)
    if (!s) throw new AppError('needs_sync', `Falta la pestaña "${title}".`)
    return s
  }

  /** Idempotente: se puede ejecutar cuantas veces se quiera. */
  async sync(): Promise<void> {
    // 1. Pestañas faltantes (con la fila de encabezado fija y en negrita).
    const existing = await this.api.getSheets()
    const titles = new Set(existing.map((s) => s.title))
    const toAdd = [S.clients, S.fields, S.users].filter((t) => !titles.has(t))
    await this.api.batchUpdate(
      toAdd.map((title) => ({ addSheet: { properties: { title, gridProperties: { frozenRowCount: 1 } } } })),
    )

    const [camposRows, userRows, clientRows] = await this.api.batchGet([a1(S.fields), a1(S.users), a1(S.clients)])

    // 2. Esquema de campos.
    let fields = parseSchema(camposRows)
    if (camposRows.length < 2) {
      fields = DEFAULT_SCHEMA
      await this.api.update(a1(S.fields, 'A1'), schemaToRows(fields))
    }
    this.fields = fields

    // 3. Usuarios: si no hay ningún admin, quien configura la hoja queda como admin.
    const users = parseUsers(userRows)
    if (!hasAnyAdmin(users)) {
      const email = this.getEmail()
      if (userRows.length === 0) await this.api.update(a1(S.users, 'A1'), [[...USERS_HEADERS], [email, 'admin']])
      else await this.api.append(a1(S.users, 'A1'), [[email, 'admin']])
    }

    // 4. Columnas de Clientes: agrega al final las que falten, sin mover las existentes.
    let header: Row = clientRows[0] ?? []
    const index = headerIndex(header)
    const missing = clientHeaders(fields).filter((k) => !index.has(k))
    if (missing.length) {
      const start = header.length + 1
      await this.api.update(a1(S.clients, `${columnLetter(start)}1`), [missing])
      header = [...header, ...missing]
    }

    // 5. Ids para filas cargadas a mano.
    const idx = headerIndex(header)
    const idCol = idx.get(META_KEYS.id)!
    const createdCol = idx.get(META_KEYS.created)
    const updates: { range: string; values: Row[] }[] = []
    clientRows.slice(1).forEach((row, i) => {
      if (isBlankRow(row) || String(row[idCol] ?? '').trim()) return
      const r = i + 2
      updates.push({ range: a1(S.clients, `${columnLetter(idCol + 1)}${r}`), values: [[newId()]] })
      if (createdCol !== undefined && !String(row[createdCol] ?? '').trim())
        updates.push({ range: a1(S.clients, `${columnLetter(createdCol + 1)}${r}`), values: [[nowIso()]] })
    })
    await this.api.batchUpdateValues(updates)

    // 6. Encabezados en negrita y fijos en las tres pestañas.
    const all = await this.api.getSheets()
    await this.api.batchUpdate(
      all
        .filter((s) => TABS.includes(s.title))
        .flatMap((s) => [
          {
            repeatCell: {
              range: { sheetId: s.sheetId, startRowIndex: 0, endRowIndex: 1 },
              cell: { userEnteredFormat: { textFormat: { bold: true } } },
              fields: 'userEnteredFormat.textFormat.bold',
            },
          },
          {
            updateSheetProperties: {
              properties: { sheetId: s.sheetId, gridProperties: { frozenRowCount: 1 } },
              fields: 'gridProperties.frozenRowCount',
            },
          },
        ]),
    )
  }
}

