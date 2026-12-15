import type { Client, FieldDef, FieldValue, FilterValue, Filters, SortState, ValuesRecord } from '../types'
import { compareText, normalize } from '../text'
import { isEmpty } from '../data/rows'

/** Texto de un valor para buscar o mostrar en una línea. */
export function valueToText(value: FieldValue): string {
  if (value === null || value === undefined) return ''
  if (Array.isArray(value)) return value.join(', ')
  if (typeof value === 'boolean') return value ? 'sí' : 'no'
  return String(value)
}

/** Índice de búsqueda por clienta: texto normalizado de todos los campos `buscable`. */
export function buildSearchIndex(clients: Client[], fields: FieldDef[]): Map<string, string> {
  const searchable = fields.filter((f) => f.searchable)
  const index = new Map<string, string>()
  for (const c of clients) {
    index.set(c.id, normalize(searchable.map((f) => valueToText(c.values[f.key])).join(' ')))
  }
  return index
}

/** Todas las palabras de la búsqueda tienen que aparecer (en cualquier campo y orden). */
export function matchesQuery(haystack: string, query: string): boolean {
  const tokens = normalize(query).split(' ').filter(Boolean)
  return tokens.every((t) => haystack.includes(t))
}

/** Filtro vacío = no restringe nada. */
export function isFilterActive(fv: FilterValue | undefined): boolean {
  if (!fv) return false
  switch (fv.kind) {
    case 'contains':
      return normalize(fv.text) !== ''
    case 'options':
      return fv.values.length > 0
    case 'range':
      return fv.min !== '' || fv.max !== ''
    case 'bool':
      return fv.value !== null
  }
}

export function matchesFilter(value: FieldValue, field: FieldDef, fv: FilterValue): boolean {
  if (!isFilterActive(fv)) return true
  switch (fv.kind) {
    case 'contains':
      return normalize(valueToText(value)).includes(normalize(fv.text))
    case 'options': {
      const wanted = new Set(fv.values.map(normalize))
      const have = Array.isArray(value) ? value : isEmpty(value) ? [] : [String(value)]
      return have.some((v) => wanted.has(normalize(v)))
    }
    case 'range': {
      if (isEmpty(value)) return false
      if (field.type === 'numero') {
        const n = typeof value === 'number' ? value : Number(value)
        if (fv.min !== '' && n < Number(fv.min)) return false
        if (fv.max !== '' && n > Number(fv.max)) return false
        return true
      }
      // fechas en formato aaaa-mm-dd: la comparación de strings es cronológica
      const s = String(value)
      if (fv.min !== '' && s < fv.min) return false
      if (fv.max !== '' && s > fv.max) return false
      return true
    }
    case 'bool':
      return value === fv.value
  }
}

/** Qué tipo de filtro corresponde a cada tipo de campo. */
export function emptyFilterFor(field: FieldDef): FilterValue {
  switch (field.type) {
    case 'seleccion':
    case 'multiseleccion':
      return { kind: 'options', values: [] }
    case 'numero':
    case 'fecha':
      return { kind: 'range', min: '', max: '' }
    case 'booleano':
      return { kind: 'bool', value: null }
    default:
      return { kind: 'contains', text: '' }
  }
}

export function applySearchAndFilters(
  clients: Client[],
  fields: FieldDef[],
  query: string,
  filters: Filters,
  index: Map<string, string> = buildSearchIndex(clients, fields),
): Client[] {
  const active = fields.filter((f) => isFilterActive(filters[f.key]))
  const q = normalize(query)
  return clients.filter((c) => {
    if (q && !matchesQuery(index.get(c.id) ?? '', q)) return false
    return active.every((f) => matchesFilter(c.values[f.key], f, filters[f.key]))
  })
}

/** Opciones de un campo de selección: las definidas en `_campos` o, si no hay, las que aparecen en los datos. */
export function optionsFor(field: FieldDef, clients: ValuesRecord[]): string[] {
  if (field.options.length) return field.options
  const seen = new Map<string, string>()
  for (const c of clients) {
    const v = c.values[field.key]
    const list = Array.isArray(v) ? v : isEmpty(v) ? [] : [String(v)]
    for (const item of list) if (!seen.has(normalize(item))) seen.set(normalize(item), item)
  }
  return [...seen.values()].sort(compareText)
}

function compareValues(a: FieldValue, b: FieldValue): number {
  const ea = isEmpty(a)
  const eb = isEmpty(b)
  if (ea || eb) return ea === eb ? 0 : ea ? 1 : -1 // vacíos siempre al final
  if (typeof a === 'number' && typeof b === 'number') return a - b
  if (typeof a === 'boolean' && typeof b === 'boolean') return Number(b) - Number(a)
  return compareText(valueToText(a), valueToText(b))
}

/** Ordena por el campo elegido y, a igualdad, por los campos del nombre. */
export function sortClients(clients: Client[], sort: SortState, tiebreak: string[] = []): Client[] {
  const keys = [sort.key, ...tiebreak.filter((k) => k !== sort.key)]
  return [...clients].sort((x, y) => {
    for (const [i, k] of keys.entries()) {
      const va = x.values[k]
      const vb = y.values[k]
      let r = compareValues(va, vb)
      if (i === 0 && sort.dir === 'desc' && !isEmpty(va) && !isEmpty(vb)) r = -r
      if (r !== 0) return r
    }
    return 0
  })
}

/** Agrupa por la inicial del campo de orden (solo para campos de texto). */
export function groupByInitial(clients: Client[], key: string): { letter: string; items: Client[] }[] {
  const groups: { letter: string; items: Client[] }[] = []
  for (const c of clients) {
    const text = normalize(valueToText(c.values[key]))
    const letter = text ? (/[a-zñ]/.test(text[0]) ? text[0].toUpperCase() : '#') : '—'
    const last = groups[groups.length - 1]
    if (last && last.letter === letter) last.items.push(c)
    else groups.push({ letter, items: [c] })
  }
  return groups
}

/** Etiqueta corta de un filtro activo, para los chips. */
export function describeFilter(field: FieldDef, fv: FilterValue, formatDate: (iso: string) => string): string {
  switch (fv.kind) {
    case 'contains':
      return `${field.label}: “${fv.text.trim()}”`
    case 'options':
      return `${field.label}: ${fv.values.join(', ')}`
    case 'bool':
      return `${field.label}: ${fv.value ? 'Sí' : 'No'}`
    case 'range': {
      const fmt = (v: string) => (field.type === 'fecha' ? formatDate(v) : v)
      if (fv.min && fv.max) return `${field.label}: ${fmt(fv.min)} – ${fmt(fv.max)}`
      if (fv.min) return `${field.label}: desde ${fmt(fv.min)}`
      return `${field.label}: hasta ${fmt(fv.max)}`
    }
  }
}
