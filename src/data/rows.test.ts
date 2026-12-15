import { describe, expect, it } from 'vitest'
import { field } from './schema'
import { clientToRow, headerIndex, parseCell, parseDate, parseNumber, rowToClient } from './rows'
import { parseUsers, resolveRole } from './roles'

const fields = [
  field('nombre', 'Nombre', 'texto'),
  field('sellos', 'Sellos', 'numero'),
  field('visita', 'Visita', 'fecha'),
  field('activa', 'Activa', 'booleano'),
  field('tags', 'Tags', 'multiseleccion'),
]

describe('celdas', () => {
  it('fechas en distintos formatos', () => {
    expect(parseDate('2026-3-5')).toBe('2026-03-05')
    expect(parseDate('05/03/2026')).toBe('2026-03-05')
    expect(parseDate(46086)).toBe('2026-03-05') // número de serie de Sheets
    expect(parseDate('cualquiera')).toBe('')
  })
  it('números con coma decimal', () => {
    expect(parseNumber('1.234,5')).toBe(1234.5)
    expect(parseNumber('12')).toBe(12)
    expect(parseNumber('abc')).toBeNull()
  })
  it('booleanos y listas', () => {
    expect(parseCell('Sí', 'booleano')).toBe(true)
    expect(parseCell(false, 'booleano')).toBe(false)
    expect(parseCell('', 'booleano')).toBeNull()
    expect(parseCell('a, b', 'multiseleccion')).toEqual(['a', 'b'])
  })
})

describe('filas ↔ fichas', () => {
  const header = ['ID', 'Nombre', 'columna_manual', 'sellos', 'visita', 'activa', 'tags', 'creado', 'actualizado']
  const row = ['abc', 'Inés', 'dato a mano', 3, '2026-01-02', true, 'x, y', '2026-01-01T00:00:00Z', '']

  it('lee por nombre de encabezado, sin importar el orden ni las mayúsculas', () => {
    const c = rowToClient(headerIndex(header), row, fields)
    expect(c).toEqual({
      id: 'abc',
      values: { nombre: 'Inés', sellos: 3, visita: '2026-01-02', activa: true, tags: ['x', 'y'] },
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '',
    })
  })

  it('al escribir conserva las columnas que no son campos', () => {
    const c = rowToClient(headerIndex(header), row, fields)
    c.values.nombre = 'Ine'
    c.values.tags = ['z']
    expect(clientToRow(header, c, fields, row)).toEqual([
      'abc', 'Ine', 'dato a mano', 3, '2026-01-02', true, 'z', '2026-01-01T00:00:00Z', '',
    ])
  })

  it('los valores vacíos se escriben como celda vacía', () => {
    const c = { id: 'n', values: { nombre: 'A', sellos: null, visita: '', activa: null, tags: [] }, createdAt: '', updatedAt: '' }
    expect(clientToRow(header, c, fields)).toEqual(['n', 'A', '', '', '', '', '', '', ''])
  })
})

describe('roles', () => {
  it('admin según _usuarios; el resto es lector', () => {
    const users = parseUsers([
      ['Email', 'Rol'],
      ['Ine@Gmail.com ', 'Admin'],
      ['ayudante@gmail.com', 'lector'],
    ])
    expect(resolveRole('ine@gmail.com', users)).toBe('admin')
    expect(resolveRole('ayudante@gmail.com', users)).toBe('lector')
    expect(resolveRole('otra@gmail.com', users)).toBe('lector')
  })
})
