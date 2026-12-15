import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SCHEMA,
  clientHeaders,
  parseFieldType,
  parseSchema,
  schemaToRows,
  serviceHeaders,
  titleFields,
} from './schema'

describe('parseSchema', () => {
  it('sin filas devuelve el esquema por defecto de la clienta', () => {
    expect(parseSchema(undefined).map((f) => f.key)).toEqual([
      'nombre',
      'celular',
      'instagram',
      'fecha_de_nacimiento',
      'datos_importantes',
    ])
    expect(parseSchema([['clave', 'etiqueta']])).toBe(DEFAULT_SCHEMA)
  })

  it('los campos acordados tienen el tipo correcto', () => {
    const types = Object.fromEntries(DEFAULT_SCHEMA.map((f) => [f.key, f.type]))
    expect(types).toEqual({
      nombre: 'texto',
      celular: 'telefono',
      instagram: 'texto',
      fecha_de_nacimiento: 'fecha',
      datos_importantes: 'texto_largo',
    })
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
      ['activo', 'Activo', 'booleano'], // `activo` es una columna interna de Clientes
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
    expect(parseSchema(schemaToRows([{ entity: 'cliente', fields: DEFAULT_SCHEMA }]))).toEqual(DEFAULT_SCHEMA)
  })

  it('encabezados de Clientes (con activo) y campos del nombre', () => {
    expect(clientHeaders(DEFAULT_SCHEMA)).toEqual([
      'id',
      'nombre',
      'celular',
      'instagram',
      'fecha_de_nacimiento',
      'datos_importantes',
      'activo',
      'creado',
      'actualizado',
    ])
    // Instagram es de texto pero no va en la lista, así el nombre visible es solo "Nombre".
    expect(titleFields(DEFAULT_SCHEMA).map((f) => f.key)).toEqual(['nombre'])
  })
})

describe('entidades en _campos', () => {
  const rows = [
    ['entidad', 'clave', 'etiqueta', 'tipo', 'min', 'max', 'entero', 'orden'],
    ['cliente', 'nombre', 'Nombre', 'texto', '', '', '', 1],
    ['', 'celular', 'Celular', 'telefono', '', '', '', 2], // entidad vacía = cliente
    ['Henna', 'color', 'Color', 'texto', '', '', '', 1],
    ['henna', 'tiempo', 'Tiempo (min)', 'numero', 0, '', '', 2],
    ['Micropigmentación', 'aguja', 'Aguja', 'texto', '', '', '', 1],
    ['henna', 'fecha', 'Pisa la fecha base', 'texto', '', '', '', 3], // reservada para servicios
    ['henna', 'resultado', 'Pisa el resultado base', 'texto', '', '', '', 4], // reservada para servicios
    ['henna', 'activo', 'Activo', 'texto', '', '', '', 5], // columna interna de Clientes
  ]

  it('cada entidad recibe solo sus campos', () => {
    expect(parseSchema(rows, 'cliente').map((f) => f.key)).toEqual(['nombre', 'celular'])
    expect(parseSchema(rows, 'henna', []).map((f) => f.key)).toEqual(['color', 'tiempo'])
    expect(parseSchema(rows, 'micropigmentacion', []).map((f) => f.key)).toEqual(['aguja'])
  })

  it('una entidad sin filas usa el valor por defecto que se le pasa', () => {
    const fallback = [{ ...DEFAULT_SCHEMA[0], key: 'por_defecto' }]
    expect(parseSchema(rows, 'lifting', fallback)).toBe(fallback)
  })

  it('lee mínimo, máximo y si es entero', () => {
    const r = [
      ['entidad', 'clave', 'etiqueta', 'tipo', 'min', 'max', 'entero'],
      ['laminado', 'resultado_x', 'Nota', 'numero', 0, 10, 'sí'],
      ['laminado', 'tiempo', 'Tiempo', 'numero', '', '', ''],
      ['laminado', 'comentario', 'Comentario', 'texto', 5, 6, 'sí'], // se ignoran en campos que no son numéricos
    ]
    const f = parseSchema(r, 'laminado', [])
    expect(f[0]).toMatchObject({ key: 'resultado_x', min: 0, max: 10, integer: true })
    expect(f[1].min).toBeUndefined()
    expect(f[1].integer).toBeUndefined()
    expect(f[2].min).toBeUndefined()
  })

  it('acepta "clienta", "clientes" y "clientas" como la ficha', () => {
    const r = [
      ['entidad', 'clave', 'etiqueta', 'tipo'],
      ['Clienta', 'a', 'A', 'texto'],
      ['clientes', 'b', 'B', 'texto'],
      ['CLIENTAS', 'c', 'C', 'texto'],
    ]
    expect(parseSchema(r, 'cliente').map((f) => f.key)).toEqual(['a', 'b', 'c'])
  })

  it('ida y vuelta de varias entidades', () => {
    const lifting = parseSchema(rows, 'henna', [])
    const out = schemaToRows([
      { entity: 'cliente', fields: DEFAULT_SCHEMA },
      { entity: 'henna', fields: lifting },
    ])
    expect(parseSchema(out, 'cliente')).toEqual(DEFAULT_SCHEMA)
    expect(parseSchema(out, 'henna', [])).toEqual(lifting)
  })

  it('encabezados de una pestaña de servicio', () => {
    const fields = parseSchema(rows, 'henna', [])
    expect(serviceHeaders(fields)).toEqual(['id', 'cliente_id', 'color', 'tiempo', 'creado', 'actualizado'])
  })
})
