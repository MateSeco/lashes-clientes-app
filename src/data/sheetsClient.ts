import { AppError } from './errors'
import type { Cell, Row } from './rows'

const API = 'https://sheets.googleapis.com/v4/spreadsheets'

export interface SheetInfo {
  title: string
  sheetId: number
}

/** Rango A1 con el nombre de pestaña entre comillas: 'Mi hoja'!A1 */
export function a1(sheet: string, range = ''): string {
  const quoted = `'${sheet.replace(/'/g, "''")}'`
  return range ? `${quoted}!${range}` : quoted
}

/** Cliente mínimo de la Google Sheets API v4 usando el token OAuth del usuario. */
export class SheetsClient {
  constructor(
    private spreadsheetId: string,
    private getToken: () => string,
  ) {}

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await fetch(`${API}/${encodeURIComponent(this.spreadsheetId)}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${this.getToken()}`,
        'Content-Type': 'application/json',
        ...(init.headers ?? {}),
      },
    })
    if (res.ok) return (await res.json()) as T
    let detail = ''
    try {
      detail = ((await res.json()) as { error?: { message?: string } }).error?.message ?? ''
    } catch {
      /* sin cuerpo */
    }
    if (res.status === 401) throw new AppError('auth', 'Tu sesión venció. Volvé a entrar.', 401)
    if (res.status === 403)
      throw new AppError('forbidden', 'Tu cuenta no tiene permiso para esta acción en la hoja.', 403)
    if (res.status === 404) throw new AppError('not_found', 'No se encontró la hoja de datos.', 404)
    throw new AppError('unknown', `Error de Google Sheets (${res.status}). ${detail}`.trim(), res.status)
  }

  async getSheets(): Promise<SheetInfo[]> {
    const data = await this.request<{ sheets: { properties: SheetInfo }[] }>(
      '?fields=sheets.properties(sheetId,title)',
    )
    return data.sheets.map((s) => s.properties)
  }

  /** Lee varios rangos de una vez. Números y booleanos llegan crudos; fechas, como texto formateado. */
  async batchGet(ranges: string[]): Promise<Row[][]> {
    if (ranges.length === 0) return []
    const q = new URLSearchParams({
      valueRenderOption: 'UNFORMATTED_VALUE',
      dateTimeRenderOption: 'FORMATTED_STRING',
    })
    ranges.forEach((r) => q.append('ranges', r))
    const data = await this.request<{ valueRanges: { values?: Row[] }[] }>(`/values:batchGet?${q}`)
    return data.valueRanges.map((v) => v.values ?? [])
  }

  async get(range: string): Promise<Row[]> {
    const [rows] = await this.batchGet([range])
    return rows
  }

  /** RAW: lo escrito se guarda tal cual (sin fórmulas ni conversiones automáticas). */
  async update(range: string, values: Cell[][]): Promise<void> {
    await this.request(`/values/${encodeURIComponent(range)}?valueInputOption=RAW`, {
      method: 'PUT',
      body: JSON.stringify({ range, values }),
    })
  }

  async batchUpdateValues(data: { range: string; values: Cell[][] }[]): Promise<void> {
    if (data.length === 0) return
    await this.request('/values:batchUpdate', {
      method: 'POST',
      body: JSON.stringify({ valueInputOption: 'RAW', data }),
    })
  }

  async append(range: string, values: Cell[][]): Promise<void> {
    await this.request(
      `/values/${encodeURIComponent(range)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
      { method: 'POST', body: JSON.stringify({ values }) },
    )
  }

  async batchUpdate(requests: unknown[]): Promise<void> {
    if (requests.length === 0) return
    await this.request(':batchUpdate', { method: 'POST', body: JSON.stringify({ requests }) })
  }
}
