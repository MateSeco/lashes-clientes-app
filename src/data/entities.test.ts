import { describe, expect, it } from 'vitest'
import { SERVICE_KEYS } from '../types'
import {
  SERVICE_LIST,
  SERVICE_TYPES,
  defaultSchemaGroups,
  formatServiceId,
  maxServiceNumber,
  nextServiceId,
  serviceSchemas,
} from './entities'
import { parseSchema, schemaToRows, serviceHeaders } from './schema'
import { validate } from './validate'

const keys = (type: (typeof SERVICE_KEYS)[number], schemas = serviceSchemas(undefined)) => schemas[type].map((f) => f.key)

describe('campos de cada servicio', () => {
  it('todos empiezan con la fecha y terminan con el resultado (la clase base)', () => {
    for (const t of SERVICE_KEYS) {
      const k = keys(t)
      expect(k[0]).toBe('fecha')
      expect(k[k.length - 1]).toBe('resultado')
    }
  })

  it('cada tipo agrega sus campos propios', () => {
    expect(keys('lifting')).toEqual([
      'fecha', 'molde_paso_1', 'tiempo_paso_1', 'molde_paso_2', 'tiempo_paso_2', 'resultado',
    ])
    expect(keys('laminado')).toEqual(['fecha', 'tiempo_paso_1', 'tiempo_paso_2', 'resultado'])
    expect(keys('henna')).toEqual(['fecha', 'color', 'tiempo', 'resultado'])
    expect(keys('alisado')).toEqual([
      'fecha', 'producto', 'tiempo_de_accion', 'temperatura_plancha', 'resultado',
    ])
    expect(keys('micropigmentacion')).toEqual(['fecha', 'aguja', 'color', 'resultado'])
  })

  it('los tipos de dato son los acordados', () => {
    const types = (t: (typeof SERVICE_KEYS)[number]) =>
      Object.fromEntries(serviceSchemas(undefined)[t].map((f) => [f.key, f.type]))
    expect(types('lifting')).toMatchObject({ molde_paso_1: 'texto', tiempo_paso_1: 'numero', resultado: 'numero' })
    expect(types('henna')).toMatchObject({ color: 'texto', tiempo: 'numero' })
    expect(types('alisado')).toMatchObject({ producto: 'texto', temperatura_plancha: 'numero' })
    expect(types('micropigmentacion')).toMatchObject({ aguja: 'texto', color: 'texto' })
  })

  it('el esquema de la hoja se puede reconstruir desde _campos', () => {
    const rows = schemaToRows(defaultSchemaGroups())
    expect(serviceSchemas(rows)).toEqual(serviceSchemas(undefined))
    expect(parseSchema(rows, 'cliente').map((f) => f.key)).toContain('datos_importantes')
  })

  it('desde _campos se pueden cambiar los campos propios pero no los base', () => {
    const rows = [
      ['entidad', 'clave', 'etiqueta', 'tipo'],
      ['henna', 'marca', 'Marca', 'texto'],
      ['henna', 'resultado', 'Otro resultado', 'texto'],
    ]
    expect(keys('henna', serviceSchemas(rows))).toEqual(['fecha', 'marca', 'resultado'])
    expect(serviceSchemas(rows).henna.at(-1)).toMatchObject({ type: 'numero', max: 10, integer: true })
  })

  it('las pestañas de servicio tienen id, cliente_id y los campos', () => {
    expect(serviceHeaders(serviceSchemas(undefined).henna)).toEqual([
      'id', 'cliente_id', 'fecha', 'color', 'tiempo', 'resultado', 'creado', 'actualizado',
    ])
  })

  it('los tipos tienen pestañas y prefijos únicos', () => {
    expect(new Set(SERVICE_LIST.map((t) => t.tab)).size).toBe(SERVICE_KEYS.length)
    expect(new Set(SERVICE_LIST.map((t) => t.prefix)).size).toBe(SERVICE_KEYS.length)
    expect(SERVICE_TYPES.micropigmentacion.label).toBe('Micropigmentación')
  })
})

describe('resultado: entero de 0 a 10', () => {
  const fields = serviceSchemas(undefined).lifting
  // Igual que el formulario: todas las claves presentes, con null o '' en lo que se dejó vacío.
  const ok = {
    fecha: '2026-12-15',
    molde_paso_1: '',
    tiempo_paso_1: null,
    molde_paso_2: '',
    tiempo_paso_2: null,
    resultado: 8,
  }

  it('acepta enteros dentro del rango y también vacío', () => {
    for (const r of [0, 5, 10, null]) expect(validate({ ...ok, resultado: r }, fields)).toEqual({})
  })

  it('rechaza decimales y valores fuera de rango', () => {
    expect(validate({ ...ok, resultado: 7.5 }, fields).resultado).toMatch(/entero/)
    expect(validate({ ...ok, resultado: 11 }, fields).resultado).toMatch(/entre 0 y 10/)
    expect(validate({ ...ok, resultado: -1 }, fields).resultado).toMatch(/entre 0 y 10/)
  })

  it('la fecha es obligatoria', () => {
    expect(validate({ ...ok, fecha: '' }, fields).fecha).toMatch(/obligatorio/)
  })

  it('el tiempo no puede ser negativo', () => {
    expect(validate({ ...ok, tiempo_paso_1: -5 }, fields).tiempo_paso_1).toMatch(/0 o más/)
    expect(validate({ ...ok, tiempo_paso_1: 12.5 }, fields)).toEqual({}) // los minutos pueden llevar decimales
  })
})

describe('ids incrementales', () => {
  it('formatea con prefijo y 4 dígitos', () => {
    expect(formatServiceId('LIF', 1)).toBe('LIF-0001')
    expect(formatServiceId('LIF', 12345)).toBe('LIF-12345')
  })

  it('el primero de cada tipo es 0001', () => {
    expect(nextServiceId('LIF', [])).toBe('LIF-0001')
  })

  it('suma uno al mayor, aunque haya huecos o filas desordenadas', () => {
    expect(nextServiceId('LIF', ['LIF-0001', 'LIF-0010', 'LIF-0003'])).toBe('LIF-0011')
  })

  it('ignora otros prefijos, ids raros y celdas vacías', () => {
    expect(nextServiceId('LIF', ['LAM-0099', 'xyz', '', null, undefined, 'LIF-0002'])).toBe('LIF-0003')
    expect(maxServiceNumber('HEN', ['LIF-0005'])).toBe(0)
  })

  it('reconoce ids escritos a mano en minúsculas y con espacios', () => {
    expect(nextServiceId('LIF', [' lif-0004 '])).toBe('LIF-0005')
  })
})
