import { describe, expect, it } from 'vitest'
import { DEFAULT_SCHEMA, clientHeaders, parseFieldType, parseSchema, schemaToRows, titleFields } from './schema'

describe('parseSchema', () => {
  it('sin filas devuelve el esquema por defecto (Nombre, Apellido, Email)', () => {
    expect(parseSchema(undefined).map((f) => f.key)).toEqual(['nombre', 'apellido', 'email'])
    expect(parseSchema([['clave', 'etiqueta']])).toBe(DEFAULT_SCHEMA)
  })

  it('lee encabezados en cualquier orden y con tildes/mayúsculas', () => {
    const rows = [
      ['Etiqueta', 'Clave', 'Tipo', 'Filtrable', 'Opciones', 'Orden', 'En lista'],
      ['Servicio', 'servicio', 'Selección', 'sí', 'Clásicas, Volumen;Lifting', 2, 'x'],
      ['Nombre', 'nombre', 'texto', 'no', '', 1, 'TRUE'],
    ]
    const f = parseSchema(rows)
    expect(f.map((x) => x.key)).toEqual(['nombre', 'servicio'])
    expect(f[1]).toMatchObject({ type: 'seleccion', filterable: true, inList: true, options: ['Clásicas', 'Volumen', 'Lifting'] })
  })

  it('genera la clave desde la etiqueta y omite reservadas y repetidas', () => {
    const rows = [
      ['clave', 'etiqueta', 'tipo'],
      ['', 'Fecha de nacimiento', 'date'],
      ['id', 'Id', 'texto'],
      ['fecha_de_nacimiento', 'Repetida', 'texto'],
    ]
    const f = parseSchema(rows)
    expect(f).toHaveLength(1)
    expect(f[0]).toMatchObject({ key: 'fecha_de_nacimiento', type: 'fecha' })
  })

  it('tipos desconocidos se tratan como texto', () => {
    expect(parseFieldType('cualquier cosa')).toBe('texto')
    expect(parseFieldType('Texto largo')).toBe('texto_largo')
    expect(parseFieldType('si/no')).toBe('booleano')
  })

  it('ida y vuelta con schemaToRows', () => {
    expect(parseSchema(schemaToRows(DEFAULT_SCHEMA))).toEqual(DEFAULT_SCHEMA)
  })

  it('encabezados de Clientes y campos del nombre', () => {
    expect(clientHeaders(DEFAULT_SCHEMA)).toEqual(['id', 'nombre', 'apellido', 'email', 'creado', 'actualizado'])
    expect(titleFields(DEFAULT_SCHEMA).map((f) => f.key)).toEqual(['nombre', 'apellido'])
  })
})
