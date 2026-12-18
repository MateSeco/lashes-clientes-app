import { describe, expect, it } from 'vitest'
import type { Client, Service, ServiceKey } from '../types'
import {
  DEFAULT_SERVICE_FILTER,
  activeServiceFilterParts,
  applyServiceFilter,
  clearServiceFilterPart,
  describeServiceFilterPart,
  lastServiceDates,
  matchesStatus,
  sortByLastService,
  type ServiceFilter,
} from './serviceFilter'

const client = (id: string, active = true): Client => ({ id, values: {}, createdAt: '', updatedAt: '', active })
const service = (clientId: string, type: ServiceKey, fecha: string | null): Service => ({
  id: `${type}-${clientId}-${fecha}`,
  type,
  clientId,
  values: { fecha },
  createdAt: '',
  updatedAt: '',
})
const filter = (patch: Partial<ServiceFilter>): ServiceFilter => ({ ...DEFAULT_SERVICE_FILTER, ...patch })

const clients = [client('a'), client('b'), client('c'), client('d', false)]
const services = [
  service('a', 'lifting', '2026-05-10'),
  service('a', 'henna', '2026-02-01'),
  service('b', 'laminado', '2026-03-15'),
  service('c', 'henna', '2026-06-20'),
  service('d', 'lifting', '2026-01-05'),
]
const ids = (list: Client[]) => list.map((c) => c.id)

describe('estado', () => {
  it('por defecto solo activas; también inactivas o todas', () => {
    const pick = (status: ServiceFilter['status']) => ids(clients.filter((c) => matchesStatus(c, status)))
    expect(pick('active')).toEqual(['a', 'b', 'c'])
    expect(pick('inactive')).toEqual(['d'])
    expect(pick('all')).toEqual(['a', 'b', 'c', 'd'])
  })
})

describe('último servicio', () => {
  it('toma la fecha más reciente de cualquier tipo', () => {
    expect(lastServiceDates(services).get('a')).toBe('2026-05-10')
  })

  it('con tipos elegidos solo cuentan servicios de esos tipos (el caso del Lifting y la Henna)', () => {
    // a: su último servicio fue un Lifting (mayo), pero entre laminado/henna el último es la Henna de febrero.
    expect(lastServiceDates(services, ['laminado', 'henna']).get('a')).toBe('2026-02-01')
    expect(lastServiceDates(services, ['laminado', 'henna']).has('d')).toBe(false)
  })

  it('ignora servicios sin fecha', () => {
    expect(lastServiceDates([service('a', 'henna', null)]).has('a')).toBe(false)
  })

  it('filtra por rango usando el último servicio de esos tipos', () => {
    // Sin tipos: a=2026-05-10, b=03-15, c=06-20 → desde mayo: a y c.
    expect(ids(applyServiceFilter(clients, services, filter({ from: '2026-05-01' })))).toEqual(['a', 'c'])
    // Con laminado o henna: a pasa a 2026-02-01 y deja de entrar en "desde mayo".
    expect(ids(applyServiceFilter(clients, services, filter({ types: ['laminado', 'henna'], from: '2026-05-01' })))).toEqual(['c'])
  })

  it('"hasta" sirve para ver quién hace tiempo que no viene; sin servicios quedan afuera', () => {
    expect(ids(applyServiceFilter(clients, services, filter({ to: '2026-04-01' })))).toEqual(['b', 'd'])
  })

  it('desde y hasta incluyen los extremos', () => {
    expect(ids(applyServiceFilter(clients, services, filter({ from: '2026-03-15', to: '2026-03-15' })))).toEqual(['b'])
  })
})

describe('servicios realizados', () => {
  it('muestra a quienes se hicieron alguno de los tipos elegidos', () => {
    expect(ids(applyServiceFilter(clients, services, filter({ types: ['henna'] })))).toEqual(['a', 'c'])
    expect(ids(applyServiceFilter(clients, services, filter({ types: ['henna', 'laminado'] })))).toEqual(['a', 'b', 'c'])
  })

  it('un servicio sin fecha igual cuenta como "se lo hizo"', () => {
    expect(ids(applyServiceFilter([client('e')], [service('e', 'alisado', null)], filter({ types: ['alisado'] })))).toEqual(['e'])
  })

  it('sin filtros activos devuelve la misma lista', () => {
    expect(applyServiceFilter(clients, services, DEFAULT_SERVICE_FILTER)).toBe(clients)
  })
})

describe('orden por último servicio', () => {
  const last = lastServiceDates(services)
  it('ascendente: la que hace más tiempo no viene, primero; sin servicios al final', () => {
    expect(ids(sortByLastService([...clients, client('z')], last, 'asc'))).toEqual(['d', 'b', 'a', 'c', 'z'])
  })
  it('descendente: la más reciente primero; sin servicios siempre al final', () => {
    expect(ids(sortByLastService([...clients, client('z')], last, 'desc'))).toEqual(['c', 'a', 'b', 'd', 'z'])
  })
  it('es estable: a igual fecha se conserva el orden de entrada', () => {
    const same = lastServiceDates([service('x', 'henna', '2026-01-01'), service('y', 'henna', '2026-01-01')])
    expect(ids(sortByLastService([client('y'), client('x')], same, 'asc'))).toEqual(['y', 'x'])
  })
})

describe('chips', () => {
  const fmt = (iso: string) => iso.split('-').reverse().join('/')
  it('sin cambios no hay nada activo; cada parte se puede quitar sola', () => {
    expect(activeServiceFilterParts(DEFAULT_SERVICE_FILTER)).toEqual([])
    const sf = filter({ status: 'all', types: ['henna'], from: '2026-01-01' })
    expect(activeServiceFilterParts(sf)).toEqual(['status', 'types', 'last'])
    expect(activeServiceFilterParts(clearServiceFilterPart(sf, 'types'))).toEqual(['status', 'last'])
    expect(clearServiceFilterPart(sf, 'status').status).toBe('active')
    expect(clearServiceFilterPart(sf, 'last')).toMatchObject({ from: '', to: '' })
  })
  it('describe cada parte', () => {
    expect(describeServiceFilterPart(filter({ status: 'inactive' }), 'status', fmt)).toBe('Estado: Inactivas')
    expect(describeServiceFilterPart(filter({ types: ['laminado', 'henna'] }), 'types', fmt)).toBe('Servicios: Laminado, Perfilado')
    expect(describeServiceFilterPart(filter({ from: '2026-05-01' }), 'last', fmt)).toBe('Último servicio: desde 01/05/2026')
    expect(describeServiceFilterPart(filter({ types: ['henna'], to: '2026-05-01' }), 'last', fmt)).toBe(
      'Último servicio (de esos): hasta 01/05/2026',
    )
  })
})
