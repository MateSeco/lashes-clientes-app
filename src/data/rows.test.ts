import { describe, expect, it } from 'vitest'
import { field } from './schema'
import {
  clientCellUpdates,
  clientToRow,
  headerIndex,
  parseCell,
  parseDate,
  parseNumber,
  rowToClient,
  rowToService,
  serviceCellUpdates,
  serviceToRow,
} from './rows'
import { hasAnyAdmin, isValidEmail, listUsers, parseDevelopers, parseUsers, resolveRole } from './roles'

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
      active: true, // sin columna `activo` = activa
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
    const c = {
      id: 'n',
      values: { nombre: 'A', sellos: null, visita: '', activa: null, tags: [] },
      createdAt: '',
      updatedAt: '',
      active: true,
    }
    expect(clientToRow(header, c, fields)).toEqual(['n', 'A', '', '', '', '', '', '', ''])
  })
})

describe('baja lógica de la clienta (columna activo)', () => {
  const header = ['id', 'nombre', 'activo', 'creado', 'actualizado']
  const nombre = [field('nombre', 'Nombre', 'texto')]

  it('vacío o "sí" es activa; false o "no" es inactiva', () => {
    const idx = headerIndex(header)
    expect(rowToClient(idx, ['a', 'Ana', '', '', ''], nombre).active).toBe(true)
    expect(rowToClient(idx, ['a', 'Ana', 'sí', '', ''], nombre).active).toBe(true)
    expect(rowToClient(idx, ['a', 'Ana', false, '', ''], nombre).active).toBe(false)
    expect(rowToClient(idx, ['a', 'Ana', 'No', '', ''], nombre).active).toBe(false)
  })

  it('al escribir guarda activo como booleano', () => {
    const c = rowToClient(headerIndex(header), ['a', 'Ana', true, '', ''], nombre)
    expect(clientToRow(header, { ...c, active: false }, nombre)[2]).toBe(false)
  })
})

describe('filas ↔ servicios', () => {
  const fields = [
    field('fecha', 'Fecha', 'fecha'),
    field('molde', 'Molde', 'texto'),
    field('tiempo', 'Tiempo', 'numero'),
    field('resultado', 'Resultado', 'numero'),
  ]
  const header = ['id', 'cliente_id', 'fecha', 'molde', 'tiempo', 'resultado', 'nota_manual', 'creado', 'actualizado']
  const row = ['LIF-0007', 'c-1', '2026-12-01', 'M+', 12, 9, 'a mano', '2026-12-01T10:00:00Z', '']

  it('lee la clienta a la que pertenece y los campos propios del tipo', () => {
    expect(rowToService('lifting', headerIndex(header), row, fields)).toEqual({
      id: 'LIF-0007',
      type: 'lifting',
      clientId: 'c-1',
      values: { fecha: '2026-12-01', molde: 'M+', tiempo: 12, resultado: 9 },
      createdAt: '2026-12-01T10:00:00Z',
      updatedAt: '',
    })
  })

  it('al escribir conserva cliente_id y las columnas manuales', () => {
    const s = rowToService('lifting', headerIndex(header), row, fields)
    s.values.resultado = 10
    expect(serviceToRow(header, s, fields, row)).toEqual([
      'LIF-0007', 'c-1', '2026-12-01', 'M+', 12, 10, 'a mano', '2026-12-01T10:00:00Z', '',
    ])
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

  it('el desarrollador también es admin, pero solo él puede abrir la hoja', () => {
    const rows = [
      ['email', 'rol'],
      ['Ine@gmail.com', 'admin'],
      ['dev@gmail.com ', 'Desarrollador'],
      ['ayudante@gmail.com', 'lector'],
    ]
    const users = parseUsers(rows)
    expect(resolveRole('dev@gmail.com', users)).toBe('admin')
    expect(resolveRole('ine@gmail.com', users)).toBe('admin')
    expect(parseDevelopers(rows)).toEqual(new Set(['dev@gmail.com']))
  })

  it('tolera errores de tipeo en el rol y, con filas repetidas, gana la última', () => {
    const rows = [
      ['email', 'rol'],
      ['a@gmail.com', 'desarolador'],
      ['b@gmail.com', 'Administradora'],
      ['c@gmail.com', 'desarrollador'],
      ['c@gmail.com', 'lector'],
    ]
    const users = parseUsers(rows)
    expect(users.get('a@gmail.com')).toBe('admin')
    expect(users.get('b@gmail.com')).toBe('admin')
    expect(users.get('c@gmail.com')).toBe('lector')
    expect(parseDevelopers(rows)).toEqual(new Set(['a@gmail.com']))
  })

  it('lista las cuentas con su rol, en el orden de la hoja y con la última fila como válida', () => {
    const rows = [
      ['email', 'rol'],
      ['Ine@gmail.com', 'admin'],
      ['dev@gmail.com', 'Desarrollador'],
      ['ayudante@gmail.com', 'lector'],
      ['ine@gmail.com ', 'lector'],
      ['', 'admin'],
    ]
    expect(listUsers(rows)).toEqual([
      { email: 'ine@gmail.com', role: 'lector' },
      { email: 'dev@gmail.com', role: 'desarrollador' },
      { email: 'ayudante@gmail.com', role: 'lector' },
    ])
    expect(listUsers(undefined)).toEqual([])
  })

  it('valida el formato del correo', () => {
    expect(isValidEmail(' ine@gmail.com ')).toBe(true)
    for (const bad of ['', 'ine', 'ine@', '@gmail.com', 'ine@gmail', 'in e@gmail.com']) expect(isValidEmail(bad)).toBe(false)
  })

  it('acepta errores de tipeo chicos pero no cualquier texto que empiece parecido', () => {
    const role = (rol: string) => parseUsers([['email', 'rol'], ['a@gmail.com', rol]]).get('a@gmail.com')
    for (const ok of ['desrrollador', 'adminn', 'admn', 'Administradora', 'DEV', 'developer']) expect(role(ok), ok).toBe('admin')
    // ante la duda no se da acceso de edición
    for (const bad of ['admin - baja', 'dev (viejo)', 'desactivado', 'dve', 'lector', '']) expect(role(bad), bad).toBe('lector')
    expect(parseDevelopers([['email', 'rol'], ['a@gmail.com', 'desrrollador'], ['b@gmail.com', 'admin']])).toEqual(new Set(['a@gmail.com']))
  })

  it('sin ningún desarrollador nadie ve el enlace, y con solo un desarrollador ya hay admin', () => {
    expect(parseDevelopers([['email', 'rol'], ['ine@gmail.com', 'admin']]).size).toBe(0)
    expect(parseDevelopers(undefined).size).toBe(0)
    expect(hasAnyAdmin(parseUsers([['email', 'rol'], ['dev@gmail.com', 'dev']]))).toBe(true)
  })
})

describe('actualizar una fila sin tocar lo que no es de la app', () => {
  const fields = [field('nombre', 'Nombre', 'texto'), field('tiempo', 'Tiempo', 'numero')]
  const header = ['id', 'nombre', 'edad_calculada', 'tiempo', 'activo', 'creado', 'actualizado']
  const row = ['a', 'Ana', 25, 12, true, '2026-01-01T00:00:00Z', '']

  it('escribe solo las columnas que administra la app: nunca las propias de la admin', () => {
    const c = rowToClient(headerIndex(header), row, fields)
    c.values.nombre = 'Ana María'
    const cols = clientCellUpdates(header, c, fields, row).map((u) => header[u.col])
    expect(cols).toEqual(['id', 'nombre', 'tiempo', 'activo', 'creado', 'actualizado'])
    expect(cols).not.toContain('edad_calculada')
  })

  it('guarda los valores nuevos y el estado activo', () => {
    const c = rowToClient(headerIndex(header), row, fields)
    const updates = clientCellUpdates(header, { ...c, active: false, values: { nombre: 'Ana María', tiempo: 15 } }, fields, row)
    const byCol = Object.fromEntries(updates.map((u) => [header[u.col], u.value]))
    expect(byCol).toMatchObject({ nombre: 'Ana María', tiempo: 15, activo: false })
  })

  it('conserva una celda que la app no entiende (p. ej. "20 min" en un número)', () => {
    const messy = ['a', 'Ana', 25, '20 min', true, '', '']
    const c = rowToClient(headerIndex(header), messy, fields)
    expect(c.values.tiempo).toBeNull() // se ve vacío en el formulario
    const cols = clientCellUpdates(header, c, fields, messy).map((u) => header[u.col])
    expect(cols).not.toContain('tiempo') // pero no se borra al guardar otro campo
  })

  it('en cambio, un valor válido que la usuaria borra sí se borra', () => {
    const c = rowToClient(headerIndex(header), row, fields)
    c.values.tiempo = null
    const upd = clientCellUpdates(header, c, fields, row).find((u) => header[u.col] === 'tiempo')
    expect(upd?.value).toBe('')
  })

  it('en servicios nunca se reescribe el cliente_id de otra fila ni se tocan columnas ajenas', () => {
    const sHeader = ['id', 'cliente_id', 'tiempo', 'nota_manual', 'creado', 'actualizado']
    const sRow = ['LIF-0001', 'c-1', 10, 'a mano', '', '']
    const s = rowToService('lifting', headerIndex(sHeader), sRow, [field('tiempo', 'Tiempo', 'numero')])
    const cols = serviceCellUpdates(sHeader, s, [field('tiempo', 'Tiempo', 'numero')], sRow).map((u) => sHeader[u.col])
    expect(cols).toEqual(['id', 'cliente_id', 'tiempo', 'creado', 'actualizado'])
  })
})
