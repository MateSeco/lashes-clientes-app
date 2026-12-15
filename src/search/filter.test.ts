import { describe, expect, it } from 'vitest'
import type { Client, FieldDef } from '../types'
import { field } from '../data/schema'
import {
  applySearchAndFilters,
  buildSearchIndex,
  describeFilter,
  groupByInitial,
  isFilterActive,
  optionsFor,
  sortClients,
} from './filter'

const fields: FieldDef[] = [
  field('nombre', 'Nombre', 'texto', { searchable: true, inList: true }),
  field('apellido', 'Apellido', 'texto', { searchable: true, inList: true }),
  field('email', 'Email', 'email', { searchable: true }),
  field('servicio', 'Servicio', 'seleccion', { filterable: true, options: ['Clásicas', 'Volumen'] }),
  field('alergias', 'Alergias', 'multiseleccion', { filterable: true }),
  field('visita', 'Visita', 'fecha', { filterable: true }),
  field('sellos', 'Sellos', 'numero', { filterable: true }),
  field('activa', 'Activa', 'booleano', { filterable: true }),
  field('notas', 'Notas', 'texto_largo'),
]

const c = (id: string, v: Partial<Client['values']>): Client => ({
  id,
  values: { nombre: '', apellido: '', email: '', servicio: '', alergias: [], visita: '', sellos: null, activa: null, notas: '', ...v },
  createdAt: '',
  updatedAt: '',
  active: true,
})

const clients = [
  c('1', { nombre: 'Inés', apellido: 'Núñez', email: 'ines@x.com', servicio: 'Volumen', visita: '2026-03-10', sellos: 4, activa: true, alergias: ['Látex'] }),
  c('2', { nombre: 'Ana', apellido: 'Pérez', email: 'ana@x.com', servicio: 'Clásicas', visita: '2026-11-02', sellos: 9, activa: false, notas: 'secreto' }),
  c('3', { nombre: 'María José', apellido: 'Álvarez', email: '', servicio: 'Volumen', sellos: null, activa: true }),
]

const run = (q: string, filters = {}) => applySearchAndFilters(clients, fields, q, filters).map((x) => x.id)

describe('búsqueda', () => {
  it('ignora mayúsculas y tildes', () => {
    expect(run('INES')).toEqual(['1'])
    expect(run('nunez')).toEqual(['1'])
    expect(run('alvarez')).toEqual(['3'])
  })
  it('exige todas las palabras, en cualquier campo y orden', () => {
    expect(run('perez ana')).toEqual(['2'])
    expect(run('maria jose')).toEqual(['3'])
    expect(run('ana inés')).toEqual([])
  })
  it('busca solo en campos buscables', () => {
    expect(run('secreto')).toEqual([])
  })
  it('búsqueda vacía devuelve todo', () => {
    expect(run('   ')).toEqual(['1', '2', '3'])
  })
  it('el índice se puede reutilizar', () => {
    const idx = buildSearchIndex(clients, fields)
    expect(applySearchAndFilters(clients, fields, 'x.com', {}, idx)).toHaveLength(2)
  })
})

describe('filtros por tipo', () => {
  it('selección: cualquiera de las opciones marcadas', () => {
    expect(run('', { servicio: { kind: 'options', values: ['volumen'] } })).toEqual(['1', '3'])
    expect(run('', { servicio: { kind: 'options', values: ['Volumen', 'Clásicas'] } })).toEqual(['1', '2', '3'])
  })
  it('multiselección', () => {
    expect(run('', { alergias: { kind: 'options', values: ['latex'] } })).toEqual(['1'])
  })
  it('rango de fechas (vacíos quedan afuera)', () => {
    expect(run('', { visita: { kind: 'range', min: '2026-06-01', max: '' } })).toEqual(['2'])
    expect(run('', { visita: { kind: 'range', min: '', max: '2026-03-10' } })).toEqual(['1'])
  })
  it('rango numérico', () => {
    expect(run('', { sellos: { kind: 'range', min: '5', max: '' } })).toEqual(['2'])
    expect(run('', { sellos: { kind: 'range', min: '0', max: '4' } })).toEqual(['1'])
  })
  it('booleano', () => {
    expect(run('', { activa: { kind: 'bool', value: true } })).toEqual(['1', '3'])
    expect(run('', { activa: { kind: 'bool', value: null } })).toEqual(['1', '2', '3'])
  })
  it('contiene', () => {
    expect(run('', { email: { kind: 'contains', text: 'ANA@' } })).toEqual(['2'])
  })
  it('combina búsqueda y filtros', () => {
    expect(run('x.com', { activa: { kind: 'bool', value: true } })).toEqual(['1'])
  })
  it('detecta filtros vacíos', () => {
    expect(isFilterActive({ kind: 'contains', text: '  ' })).toBe(false)
    expect(isFilterActive({ kind: 'range', min: '', max: '' })).toBe(false)
    expect(isFilterActive({ kind: 'options', values: ['a'] })).toBe(true)
  })
})

describe('orden y agrupado', () => {
  it('ordena por apellido sin importar tildes, y desempata por nombre', () => {
    const extra = c('4', { nombre: 'Belén', apellido: 'perez' })
    const sorted = sortClients([...clients, extra], { key: 'apellido', dir: 'asc' }, ['nombre'])
    expect(sorted.map((x) => x.id)).toEqual(['3', '1', '2', '4'])
  })
  it('los vacíos van al final también en orden descendente', () => {
    const sorted = sortClients(clients, { key: 'sellos', dir: 'desc' })
    expect(sorted.map((x) => x.id)).toEqual(['2', '1', '3'])
  })
  it('agrupa por inicial sin tilde', () => {
    const sorted = sortClients(clients, { key: 'apellido', dir: 'asc' })
    expect(groupByInitial(sorted, 'apellido').map((g) => g.letter)).toEqual(['A', 'N', 'P'])
  })
})

describe('opciones y etiquetas', () => {
  it('usa las opciones definidas o, si no hay, las de los datos', () => {
    expect(optionsFor(fields[3], clients)).toEqual(['Clásicas', 'Volumen'])
    expect(optionsFor(fields[4], clients)).toEqual(['Látex'])
  })
  it('describe un filtro de rango', () => {
    expect(describeFilter(fields[6], { kind: 'range', min: '3', max: '' }, (s) => s)).toBe('Sellos: desde 3')
  })
})
