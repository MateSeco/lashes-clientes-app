import { SERVICE_KEYS, type FieldDef, type ServiceKey } from '../types'
import { CLIENT_ENTITY, DEFAULT_SCHEMA, field, parseSchema, type SchemaGroup } from './schema'

/*
 * Modelo de datos
 * ---------------
 * Una clienta tiene muchos servicios (relación 1 a N). En la hoja:
 *   - la pestaña `Clientes` tiene una fila por clienta;
 *   - cada tipo de servicio tiene SU pestaña (Lifting, Laminado, Henna, Alisado, Micropigmentacion),
 *     con una fila por servicio realizado y una columna `cliente_id` que apunta a la clienta.
 *
 * Todos los servicios comparten un id, una fecha y un resultado (la "clase base"); cada tipo agrega sus
 * propios campos. La herencia vive acá, en el código: la hoja queda plana, fácil de leer y de filtrar.
 */

/** Campos base: fecha al principio y resultado al final de cada servicio. */
export const SERVICE_DATE_FIELD: FieldDef = field('fecha', 'Fecha', 'fecha', {
  required: true,
  wide: true, // sola en su fila, para que los pares molde/tiempo queden juntos
  order: 0,
})
export const SERVICE_RESULT_FIELD: FieldDef = field('resultado', 'Resultado (0-10)', 'numero', {
  min: 0,
  max: 10,
  integer: true,
  order: 9999,
})

/** Campos completos de un servicio: base + los propios del tipo. */
export function withBaseFields(specific: FieldDef[]): FieldDef[] {
  return [SERVICE_DATE_FIELD, ...specific, SERVICE_RESULT_FIELD]
}

export interface ServiceType {
  key: ServiceKey
  /** Nombre que se ve en pantalla. */
  label: string
  /** Pestaña de la hoja donde viven estos servicios. */
  tab: string
  /** Prefijo del id incremental: LIF-0001, LIF-0002… */
  prefix: string
  /** Campos propios del tipo (sin los base). Se copian a `_campos` la primera vez y desde ahí se editan en la hoja. */
  defaults: FieldDef[]
}

const minutes = (key: string, label: string, order: number) =>
  field(key, `${label} (min)`, 'numero', { min: 0, order })

export const SERVICE_TYPES: Record<ServiceKey, ServiceType> = {
  lifting: {
    key: 'lifting',
    label: 'Lifting',
    tab: 'Lifting',
    prefix: 'LIF',
    defaults: [
      field('molde_paso_1', 'Molde paso 1', 'texto', { order: 1 }),
      minutes('tiempo_paso_1', 'Tiempo paso 1', 2),
      field('molde_paso_2', 'Molde paso 2', 'texto', { order: 3 }),
      minutes('tiempo_paso_2', 'Tiempo paso 2', 4),
    ],
  },
  laminado: {
    key: 'laminado',
    label: 'Laminado',
    tab: 'Laminado',
    prefix: 'LAM',
    defaults: [minutes('tiempo_paso_1', 'Tiempo paso 1', 1), minutes('tiempo_paso_2', 'Tiempo paso 2', 2)],
  },
  henna: {
    key: 'henna',
    // Se muestra como "Perfilado"; la clave, la pestaña (`Henna`) y el prefijo (`HEN`) no cambian para no romper la hoja ya cargada.
    label: 'Perfilado',
    tab: 'Henna',
    prefix: 'HEN',
    defaults: [field('color', 'Color', 'texto', { order: 1 }), minutes('tiempo', 'Tiempo', 2)],
  },
  alisado: {
    key: 'alisado',
    label: 'Alisado',
    tab: 'Alisado',
    prefix: 'ALI',
    defaults: [
      field('producto', 'Producto', 'texto', { order: 1 }),
      minutes('tiempo_de_accion', 'Tiempo de acción', 2),
      field('temperatura_plancha', 'Temperatura plancha (°C)', 'numero', { min: 0, order: 3 }),
    ],
  },
  micropigmentacion: {
    key: 'micropigmentacion',
    label: 'Micropigmentación',
    tab: 'Micropigmentacion',
    prefix: 'MIC',
    defaults: [field('aguja', 'Aguja', 'texto', { order: 1 }), field('color', 'Color', 'texto', { order: 2 })],
  },
}

/** Los tipos de servicio en el orden en que se ofrecen. */
export const SERVICE_LIST: ServiceType[] = SERVICE_KEYS.map((k) => SERVICE_TYPES[k])

/** Esquemas de todos los tipos de servicio a partir de las filas de `_campos` (con los campos base incluidos). */
export function serviceSchemas(camposRows: unknown[][] | undefined): Record<ServiceKey, FieldDef[]> {
  const out = {} as Record<ServiceKey, FieldDef[]>
  for (const t of SERVICE_LIST) out[t.key] = withBaseFields(parseSchema(camposRows, t.key, t.defaults))
  return out
}

/** Lo que se escribe en `_campos` cuando la hoja se configura por primera vez. */
export function defaultSchemaGroups(): SchemaGroup[] {
  return [
    { entity: CLIENT_ENTITY, fields: DEFAULT_SCHEMA },
    ...SERVICE_LIST.map((t) => ({ entity: t.key, fields: t.defaults })),
  ]
}

// ---------- Ids incrementales ----------

export function formatServiceId(prefix: string, n: number): string {
  return `${prefix}-${String(n).padStart(4, '0')}`
}

/** Mayor número usado con ese prefijo (0 si no hay ninguno). Ignora ids que no siguen el formato. */
export function maxServiceNumber(prefix: string, ids: unknown[]): number {
  const re = new RegExp(`^${prefix}-(\\d+)$`, 'i')
  let max = 0
  for (const raw of ids) {
    const m = String(raw ?? '').trim().match(re)
    if (m) max = Math.max(max, Number(m[1]))
  }
  return max
}

/** Siguiente id: el mayor existente + 1. Si se elimina el último servicio de un tipo, su número se vuelve a usar. */
export function nextServiceId(prefix: string, existingIds: unknown[]): string {
  return formatServiceId(prefix, maxServiceNumber(prefix, existingIds) + 1)
}
