import type { Client, Service, ServiceKey } from '../types'
import { SERVICE_TYPES } from '../data/entities'

/** Filtros que no salen de `_campos` porque dependen del estado de la ficha y de sus servicios. */
export type StatusFilter = 'active' | 'inactive' | 'all'

export interface ServiceFilter {
  status: StatusFilter
  /** Tipos de servicio elegidos: aparecen las clientas que se hicieron alguno de ellos. Vacío = cualquiera. */
  types: ServiceKey[]
  /** Rango (aaaa-mm-dd) para la fecha del último servicio. Vacío = sin límite. */
  from: string
  to: string
}

export const DEFAULT_SERVICE_FILTER: ServiceFilter = { status: 'active', types: [], from: '', to: '' }

/** Clave especial de "Ordenar por" para el último servicio (no es un campo de `_campos`). */
export const LAST_SERVICE_SORT_KEY = '__ultimo_servicio'

export type ServiceFilterPart = 'status' | 'types' | 'last'

export function isServiceFilterPartActive(sf: ServiceFilter, part: ServiceFilterPart): boolean {
  if (part === 'status') return sf.status !== DEFAULT_SERVICE_FILTER.status
  if (part === 'types') return sf.types.length > 0
  return sf.from !== '' || sf.to !== ''
}

export function activeServiceFilterParts(sf: ServiceFilter): ServiceFilterPart[] {
  return (['status', 'types', 'last'] as const).filter((p) => isServiceFilterPartActive(sf, p))
}

/** Vuelve a su valor por defecto una parte del filtro (para quitar un chip). */
export function clearServiceFilterPart(sf: ServiceFilter, part: ServiceFilterPart): ServiceFilter {
  if (part === 'status') return { ...sf, status: DEFAULT_SERVICE_FILTER.status }
  if (part === 'types') return { ...sf, types: [] }
  return { ...sf, from: '', to: '' }
}

/** Fecha del último servicio de cada clienta. Si hay tipos elegidos, solo cuentan los servicios de esos tipos. */
export function lastServiceDates(services: Service[], types: ServiceKey[] = []): Map<string, string> {
  const wanted = types.length ? new Set(types) : null
  const last = new Map<string, string>()
  for (const s of services) {
    if (wanted && !wanted.has(s.type)) continue
    const date = s.values.fecha
    if (typeof date !== 'string' || !date) continue
    // fechas aaaa-mm-dd: la comparación de textos es cronológica
    if (!last.has(s.clientId) || date > last.get(s.clientId)!) last.set(s.clientId, date)
  }
  return last
}

export function matchesStatus(client: Client, status: StatusFilter): boolean {
  return status === 'all' || (status === 'active') === client.active
}

/** Aplica servicios realizados y último servicio (el estado se aplica aparte, porque define el universo de la lista). */
export function applyServiceFilter(clients: Client[], services: Service[], sf: ServiceFilter): Client[] {
  if (!isServiceFilterPartActive(sf, 'types') && !isServiceFilterPartActive(sf, 'last')) return clients
  const wanted = sf.types.length ? new Set(sf.types) : null
  const withType = new Set<string>()
  if (wanted) for (const s of services) if (wanted.has(s.type)) withType.add(s.clientId)
  const last = lastServiceDates(services, sf.types)
  return clients.filter((c) => {
    if (wanted && !withType.has(c.id)) return false
    if (isServiceFilterPartActive(sf, 'last')) {
      const d = last.get(c.id)
      if (!d) return false // sin ningún servicio (de esos tipos) no hay fecha que comparar
      if (sf.from && d < sf.from) return false
      if (sf.to && d > sf.to) return false
    }
    return true
  })
}

/** Ordena por la fecha del último servicio; las clientas sin servicios van siempre al final. Es estable. */
export function sortByLastService(clients: Client[], last: Map<string, string>, dir: 'asc' | 'desc'): Client[] {
  return [...clients].sort((a, b) => {
    const da = last.get(a.id)
    const db = last.get(b.id)
    if (!da || !db) return da === db ? 0 : da ? -1 : 1
    if (da === db) return 0
    return (da < db ? -1 : 1) * (dir === 'asc' ? 1 : -1)
  })
}

/** Texto corto de cada parte activa del filtro, para los chips. */
export function describeServiceFilterPart(
  sf: ServiceFilter,
  part: ServiceFilterPart,
  formatDate: (iso: string) => string,
): string {
  if (part === 'status') return `Estado: ${sf.status === 'inactive' ? 'Inactivas' : 'Todas'}`
  if (part === 'types') return `Servicios: ${sf.types.map((t) => SERVICE_TYPES[t].label).join(', ')}`
  const prefix = sf.types.length ? 'Último servicio (de esos)' : 'Último servicio'
  if (sf.from && sf.to) return `${prefix}: ${formatDate(sf.from)} – ${formatDate(sf.to)}`
  if (sf.from) return `${prefix}: desde ${formatDate(sf.from)}`
  return `${prefix}: hasta ${formatDate(sf.to)}`
}
