import type { Client, ClientValues, FieldDef, Service, ServiceKey } from '../types'
import { columnLetter, normalize } from '../text'
import { config } from '../config'
import { AppError } from './errors'
import {
  DEFAULT_SCHEMA,
  META_KEYS,
  SCHEMA_HEADERS,
  clientHeaders,
  parseSchema,
  schemaToRows,
  serviceHeaders,
} from './schema'
import {
  SERVICE_LIST,
  SERVICE_TYPES,
  defaultSchemaGroups,
  formatServiceId,
  maxServiceNumber,
  nextServiceId,
  serviceSchemas,
} from './entities'
import { USERS_HEADERS, hasAnyAdmin, isValidEmail, listUsers, parseDevelopers, parseUsers, resolveRole } from './roles'
import {
  clientCellUpdates,
  clientToRow,
  headerIndex,
  isBlankRow,
  newId,
  nowIso,
  rowToClient,
  rowToService,
  serviceCellUpdates,
  serviceToRow,
  type CellUpdate,
  type Row,
} from './rows'
import { a1, SheetsClient, type SheetInfo } from './sheetsClient'
import { TEMP_ID_PREFIX, type DataRepo, type LoadResult } from './repo'

const S = config.sheets
/** Sin estas pestañas la app no puede arrancar. Las de servicios, si faltan, las crea la sincronización. */
const CORE_TABS: string[] = [S.clients, S.fields, S.users]
const SERVICE_TABS: string[] = SERVICE_LIST.map((t) => t.tab)
const ALL_TABS: string[] = [...CORE_TABS, ...SERVICE_TABS]

/** Fila de `_usuarios` con el correo y el rol en las columnas que indica el encabezado (que puede estar en cualquier orden). */
function userRow(header: Row, email: string, role: string): Row {
  const index = headerIndex(header)
  const iEmail = index.get('email') ?? 0
  const iRole = index.get('rol') ?? 1
  const row: Row = Array.from({ length: Math.max(header.length, iEmail + 1, iRole + 1) }, () => '')
  row[iEmail] = email
  row[iRole] = role
  return row
}

const NO_ID_MSG = 'Este registro todavía no tiene id. Sincronizá la hoja y probá de nuevo.'

/** Fuente de datos real: la Google Sheet compartida por la admin. */
export class SheetsRepo implements DataRepo {
  private api: SheetsClient
  private fields: FieldDef[] = DEFAULT_SCHEMA
  private schemas: Record<ServiceKey, FieldDef[]> = serviceSchemas(undefined)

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
    const wanted = [S.fields, S.clients, S.users, ...SERVICE_TABS]
    const present = wanted.filter((t) => titles.has(t))
    const values = await this.api.batchGet(present.map((t) => a1(t)))
    const byTitle = new Map(present.map((t, i) => [t, values[i]]))

    const campos = byTitle.get(S.fields)
    const fields = parseSchema(campos)
    const schemas = serviceSchemas(campos)
    this.fields = fields
    this.schemas = schemas
    const users = parseUsers(byTitle.get(S.users))
    const role = resolveRole(this.getEmail(), users)
    const canOpenSheet = parseDevelopers(byTitle.get(S.users)).has(normalize(this.getEmail()))

    let rowsWithoutId = 0
    const missingColumns: string[] = []

    // Clientes
    const clientRows = byTitle.get(S.clients) ?? []
    const header = clientRows[0] ?? []
    const index = headerIndex(header)
    clientHeaders(fields)
      .filter((k) => !index.has(k))
      .forEach((k) => missingColumns.push(`${S.clients}.${k}`))
    const clients: Client[] = []
    clientRows.slice(1).forEach((row, i) => {
      if (isBlankRow(row)) return
      const c = rowToClient(index, row, fields)
      if (!c.id) {
        rowsWithoutId++
        c.id = `${TEMP_ID_PREFIX}${i + 2}` // provisorio hasta sincronizar
      }
      clients.push(c)
    })

    // Servicios (una pestaña por tipo; si falta alguna, queda en `missingSheets` y se crea al sincronizar)
    const services: Service[] = []
    for (const t of SERVICE_LIST) {
      const rows = byTitle.get(t.tab)
      if (!rows) continue
      const sIndex = headerIndex(rows[0] ?? [])
      serviceHeaders(schemas[t.key])
        .filter((k) => !sIndex.has(k))
        .forEach((k) => missingColumns.push(`${t.tab}.${k}`))
      rows.slice(1).forEach((row, i) => {
        if (isBlankRow(row)) return
        const s = rowToService(t.key, sIndex, row, schemas[t.key])
        if (!s.id) {
          rowsWithoutId++
          s.id = `${TEMP_ID_PREFIX}${t.key}-${i + 2}`
        }
        services.push(s)
      })
    }

    const missingSheets = wanted.filter((t) => !titles.has(t))
    const coreMissing = CORE_TABS.some((t) => !titles.has(t))
    return {
      fields,
      clients,
      serviceSchemas: schemas,
      services,
      role,
      users: listUsers(byTitle.get(S.users)),
      canOpenSheet,
      needsSetup: coreMissing || header.length === 0 || !hasAnyAdmin(users),
      pending: { missingSheets, missingColumns, rowsWithoutId },
    }
  }

  /**
   * Lee una pestaña completa (unos cientos de filas: es liviano) para ubicar filas por id.
   * `required` son las columnas que hacen falta para guardar: si alguna no existe todavía (por ejemplo, un campo
   * recién agregado en `_campos`), se pide sincronizar en vez de descartar ese dato en silencio.
   */
  private async readTab(tab: string, required: string[]): Promise<{ header: Row; rows: Row[] }> {
    let rows: Row[]
    try {
      rows = await this.api.get(a1(tab))
    } catch (e) {
      // Google responde 400 cuando el rango apunta a una pestaña que no existe.
      if (e instanceof AppError && e.status === 400)
        throw new AppError('needs_sync', `Falta la pestaña "${tab}". Sincronizá la hoja y probá de nuevo.`)
      throw e
    }
    const header = rows[0] ?? []
    const index = headerIndex(header)
    if (required.some((k) => !index.has(k)))
      throw new AppError('needs_sync', 'La hoja necesita sincronizarse antes de editar.')
    return { header, rows }
  }

  private findRow(header: Row, rows: Row[], id: string): number {
    if (id.startsWith(TEMP_ID_PREFIX)) throw new AppError('needs_sync', NO_ID_MSG)
    const col = headerIndex(header).get(META_KEYS.id)!
    const i = rows.findIndex((r, n) => n > 0 && String(r[col] ?? '').trim() === id)
    if (i < 0) throw new AppError('conflict', 'El registro ya no existe en la hoja. Actualizá la lista.')
    return i // índice 0-based dentro de rows (fila de Sheets = i + 1)
  }

  /** Escribe solo esas celdas de la fila `i` (índice 0-based dentro de las filas leídas). */
  private writeCells(tab: string, i: number, cells: CellUpdate[]): Promise<void> {
    return this.api.batchUpdateValues(
      cells.map((c) => ({ range: a1(tab, `${columnLetter(c.col + 1)}${i + 1}`), values: [[c.value]] })),
    )
  }

  // ---------- Clientas ----------

  async create(values: ClientValues): Promise<Client> {
    const header = (await this.api.get(a1(S.clients, '1:1')))[0] ?? []
    const index = headerIndex(header)
    if (clientHeaders(this.fields).some((k) => !index.has(k)))
      throw new AppError('needs_sync', 'La hoja necesita sincronizarse antes de agregar fichas.')
    const now = nowIso()
    const client: Client = { id: newId(), values, createdAt: now, updatedAt: now, active: true }
    await this.api.append(a1(S.clients, 'A1'), [clientToRow(header, client, this.fields)])
    return client
  }

  /** Reescribe la fila de una clienta con `change` aplicado sobre lo que ya hay en la hoja. */
  private async changeClient(id: string, change: (existing: Client) => Partial<Client>): Promise<Client> {
    const { header, rows } = await this.readTab(S.clients, clientHeaders(this.fields))
    const i = this.findRow(header, rows, id)
    const existing = rowToClient(headerIndex(header), rows[i], this.fields)
    const client: Client = { ...existing, ...change(existing), id, updatedAt: nowIso() }
    await this.writeCells(S.clients, i, clientCellUpdates(header, client, this.fields, rows[i]))
    return client
  }

  update(id: string, values: ClientValues): Promise<Client> {
    return this.changeClient(id, () => ({ values }))
  }

  setActive(id: string, active: boolean): Promise<Client> {
    return this.changeClient(id, () => ({ active }))
  }

  // ---------- Servicios ----------

  async createService(type: ServiceKey, clientId: string, values: ClientValues): Promise<Service> {
    if (clientId.startsWith(TEMP_ID_PREFIX)) throw new AppError('needs_sync', NO_ID_MSG)
    const t = SERVICE_TYPES[type]
    const { header, rows } = await this.readTab(t.tab, serviceHeaders(this.schemas[type]))
    const idCol = headerIndex(header).get(META_KEYS.id)!
    const now = nowIso()
    // El id sale del mayor que ya hay en la hoja: dos tablets guardando en el mismo instante podrían repetirlo.
    const id = nextServiceId(t.prefix, rows.slice(1).map((r) => r[idCol]))
    const service: Service = { id, type, clientId, values, createdAt: now, updatedAt: now }
    await this.api.append(a1(t.tab, 'A1'), [serviceToRow(header, service, this.schemas[type])])
    await this.rejectIfIdRepeated(type, service)
    return service
  }

  /**
   * Google Sheets no permite "guardar solo si el id no existe", así que el id se comprueba después de escribir. Si otra
   * persona guardó el mismo id en el mismo instante, la fila que quedó primero en la hoja lo conserva y la otra se
   * deshace y avisa: nunca quedan dos servicios con el mismo id (a lo sumo, uno hay que volver a cargarlo).
   */
  private async rejectIfIdRepeated(type: ServiceKey, service: Service): Promise<void> {
    const t = SERVICE_TYPES[type]
    // Si no se puede comprobar (por ejemplo, se cortó internet justo ahora), el servicio ya quedó guardado: no se lo desmiente.
    if ((await this.losingRow(type, service).catch(() => null)) === null) return
    const sheet = await this.sheetInfo(t.tab)
    // Se vuelve a leer justo antes de borrar: el índice tiene que ser el de ahora, no el de hace un momento.
    const i = await this.losingRow(type, service)
    if (i === null) return
    await this.api.batchUpdate([
      { deleteDimension: { range: { sheetId: sheet.sheetId, dimension: 'ROWS', startIndex: i, endIndex: i + 1 } } },
    ])
    throw new AppError(
      'conflict',
      'Otra persona guardó un servicio al mismo tiempo y el número de este se repitió. No se guardó: probá de nuevo.',
    )
  }

  /**
   * Índice (0-based dentro de la pestaña) de la fila recién guardada si su id quedó repetido y es la que debe deshacerse;
   * null si el id es único o si la fila ganó (la primera con ese id). La fila propia se reconoce por clienta y fecha de creación.
   */
  private async losingRow(type: ServiceKey, service: Service): Promise<number | null> {
    const { header, rows } = await this.readTab(SERVICE_TYPES[type].tab, [META_KEYS.id, META_KEYS.clientId, META_KEYS.created])
    const index = headerIndex(header)
    const cell = (r: Row, key: string) => String(r[index.get(key)!] ?? '').trim()
    const same = rows.flatMap((r, i) => (i > 0 && cell(r, META_KEYS.id) === service.id ? [i] : []))
    const own = same.find(
      (i) => cell(rows[i], META_KEYS.created) === service.createdAt && cell(rows[i], META_KEYS.clientId) === service.clientId,
    )
    return own !== undefined && own !== same[0] ? own : null
  }

  async updateService(type: ServiceKey, id: string, values: ClientValues): Promise<Service> {
    const t = SERVICE_TYPES[type]
    const fields = this.schemas[type]
    const { header, rows } = await this.readTab(t.tab, serviceHeaders(fields))
    const i = this.findRow(header, rows, id)
    const existing = rowToService(type, headerIndex(header), rows[i], fields)
    const service: Service = { ...existing, values, updatedAt: nowIso() }
    await this.writeCells(t.tab, i, serviceCellUpdates(header, service, fields, rows[i]))
    return service
  }

  async removeService(type: ServiceKey, id: string): Promise<void> {
    const t = SERVICE_TYPES[type]
    const sheet = await this.sheetInfo(t.tab)
    // Se lee justo antes de borrar: si otra persona agregó o quitó filas en el medio, el índice quedaría corrido.
    const { header, rows } = await this.readTab(t.tab, [META_KEYS.id])
    const i = this.findRow(header, rows, id)
    await this.api.batchUpdate([
      { deleteDimension: { range: { sheetId: sheet.sheetId, dimension: 'ROWS', startIndex: i, endIndex: i + 1 } } },
    ])
  }

  // ---------- Usuarios (`_usuarios`) ----------

  /**
   * Lee `_usuarios` y devuelve las filas (índice 0-based dentro de lo leído) que corresponden a un correo.
   * Rechaza cambios sobre la propia cuenta (para no quedarse sin admin) y sobre el desarrollador (se cambia en la hoja).
   */
  private async findUserRows(email: string, forChange: boolean) {
    const target = normalize(email)
    const me = normalize(this.getEmail())
    const { header, rows } = await this.readTab(S.users, [...USERS_HEADERS])
    const index = headerIndex(header)
    const iEmail = index.get('email')!
    const iRole = index.get('rol')!
    const matches = rows.flatMap((r, i) => (i > 0 && normalize(r[iEmail]) === target ? [i] : []))
    // Se mira la hoja tal como está ahora, no la pantalla: otra admin pudo cambiar la lista en el medio. Como quien actúa
    // tiene que seguir siendo admin y no puede cambiarse a sí misma, nunca se queda la hoja sin admin.
    const users = listUsers(rows)
    const actor = users.find((u) => normalize(u.email) === me)
    if (!actor || actor.role === 'lector') throw new AppError('conflict', 'Tu cuenta ya no figura como admin. Actualizá la app.')
    if (forChange) {
      if (!matches.length) throw new AppError('conflict', 'Esa cuenta ya no figura en la lista. Actualizá y probá de nuevo.')
      if (target === me) throw new AppError('conflict', 'No podés cambiar ni quitar tu propio acceso.')
      if (users.find((u) => normalize(u.email) === target)?.role === 'desarrollador')
        throw new AppError('conflict', 'El rol de desarrollador solo se puede cambiar directamente en la hoja.')
    }
    return { header, iRole, matches }
  }

  async addUser(email: string, role: 'admin' | 'lector'): Promise<void> {
    const clean = email.trim().toLowerCase()
    if (!isValidEmail(clean)) throw new AppError('conflict', 'Ese correo no es válido.')
    const { header, matches } = await this.findUserRows(clean, false)
    if (matches.length) throw new AppError('conflict', 'Ese correo ya figura en la lista.')
    await this.api.append(a1(S.users, 'A1'), [userRow(header, clean, role)])
  }

  async setUserRole(email: string, role: 'admin' | 'lector'): Promise<void> {
    const { iRole, matches } = await this.findUserRows(email, true)
    await this.api.batchUpdateValues(
      matches.map((i) => ({ range: a1(S.users, `${columnLetter(iRole + 1)}${i + 1}`), values: [[role]] })),
    )
  }

  async removeUser(email: string): Promise<void> {
    const sheet = await this.sheetInfo(S.users)
    const { matches } = await this.findUserRows(email, true)
    // De abajo hacia arriba, para que borrar una fila no corra el índice de las que faltan.
    await this.api.batchUpdate(
      [...matches]
        .sort((a, b) => b - a)
        .map((i) => ({ deleteDimension: { range: { sheetId: sheet.sheetId, dimension: 'ROWS', startIndex: i, endIndex: i + 1 } } })),
    )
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
    const toAdd = ALL_TABS.filter((t) => !titles.has(t))
    await this.api.batchUpdate(
      toAdd.map((title) => ({ addSheet: { properties: { title, gridProperties: { frozenRowCount: 1 } } } })),
    )

    const [camposRows, userRows, clientRows, ...serviceRows] = await this.api.batchGet([
      a1(S.fields),
      a1(S.users),
      a1(S.clients),
      ...SERVICE_TABS.map((t) => a1(t)),
    ])

    // 2. Esquema de campos: la primera vez se copian los de la clienta y los de cada servicio.
    //    Después se editan en la hoja; acá solo se agregan las columnas de `_campos` que falten.
    let campos = camposRows
    if (camposRows.length < 2) {
      campos = schemaToRows(defaultSchemaGroups())
      await this.api.update(a1(S.fields, 'A1'), campos)
    } else {
      const have = headerIndex(camposRows[0])
      const missing = SCHEMA_HEADERS.filter((h) => !have.has(h))
      if (missing.length) await this.api.update(a1(S.fields, `${columnLetter(camposRows[0].length + 1)}1`), [missing])
    }
    const fields = parseSchema(campos)
    const schemas = serviceSchemas(campos)
    this.fields = fields
    this.schemas = schemas

    // 3. Usuarios: si no hay ningún admin, quien configura la hoja queda como admin.
    const users = parseUsers(userRows)
    if (!hasAnyAdmin(users)) {
      const email = this.getEmail()
      if (userRows.length === 0) await this.api.update(a1(S.users, 'A1'), [[...USERS_HEADERS], [email, 'admin']])
      else await this.api.append(a1(S.users, 'A1'), [userRow(userRows[0], email, 'admin')])
    }

    // 4. Columnas e ids de Clientes y de cada pestaña de servicio.
    //    Las columnas que faltan se agregan al final, sin mover las existentes.
    //    Las filas cargadas a mano reciben id: uuid para clientas, PREFIJO-NNNN incremental para servicios.
    const tabs: { tab: string; rows: Row[]; expected: string[]; prefix: string | null }[] = [
      { tab: S.clients, rows: clientRows, expected: clientHeaders(fields), prefix: null },
      ...SERVICE_LIST.map((t, i) => ({
        tab: t.tab,
        rows: serviceRows[i],
        expected: serviceHeaders(schemas[t.key]),
        prefix: t.prefix,
      })),
    ]
    const updates: { range: string; values: Row[] }[] = []
    for (const { tab, rows, expected, prefix } of tabs) {
      let header: Row = rows[0] ?? []
      const missing = expected.filter((k) => !headerIndex(header).has(k))
      if (missing.length) {
        updates.push({ range: a1(tab, `${columnLetter(header.length + 1)}1`), values: [missing] })
        header = [...header, ...missing]
      }
      const idx = headerIndex(header)
      const idCol = idx.get(META_KEYS.id)!
      const createdCol = idx.get(META_KEYS.created)
      let last = prefix ? maxServiceNumber(prefix, rows.slice(1).map((r) => r[idCol])) : 0
      rows.slice(1).forEach((row, i) => {
        if (isBlankRow(row) || String(row[idCol] ?? '').trim()) return
        const r = i + 2
        const id = prefix ? formatServiceId(prefix, ++last) : newId()
        updates.push({ range: a1(tab, `${columnLetter(idCol + 1)}${r}`), values: [[id]] })
        if (createdCol !== undefined && !String(row[createdCol] ?? '').trim())
          updates.push({ range: a1(tab, `${columnLetter(createdCol + 1)}${r}`), values: [[nowIso()]] })
      })
    }
    await this.api.batchUpdateValues(updates)

    // 5. Encabezados en negrita y fijos en todas las pestañas.
    const all = await this.api.getSheets()
    await this.api.batchUpdate(
      all
        .filter((s) => ALL_TABS.includes(s.title))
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
