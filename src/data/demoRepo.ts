import type { Client, ClientValues, FieldDef, Role } from '../types'
import { DEFAULT_SCHEMA, field } from './schema'
import { newId, nowIso } from './rows'
import { AppError } from './errors'
import type { DataRepo, LoadResult } from './repo'

/**
 * Esquema de DEMOSTRACIÓN: los 3 campos acordados + campos de ejemplo para mostrar
 * cómo se ven los distintos tipos y filtros. La hoja real arranca solo con Nombre, Apellido y Email.
 */
export const DEMO_SCHEMA: FieldDef[] = [
  ...DEFAULT_SCHEMA,
  field('telefono', 'Teléfono', 'telefono', { searchable: true, order: 4 }),
  field('servicio', 'Servicio', 'seleccion', {
    inList: true,
    filterable: true,
    searchable: true,
    options: ['Clásicas', 'Volumen', 'Híbridas', 'Lifting', 'Micro'],
    order: 5,
  }),
  field('ultima_visita', 'Última visita', 'fecha', { filterable: true, order: 6 }),
  field('sellos', 'Sellos en tarjeta', 'numero', { filterable: true, order: 7 }),
  field('alergias', 'Alergias', 'multiseleccion', {
    filterable: true,
    options: ['Látex', 'Cianoacrilato', 'Parches de gel'],
    order: 8,
  }),
  field('activa', 'Clienta activa', 'booleano', { filterable: true, order: 9 }),
  field('notas', 'Notas', 'texto_largo', { searchable: true, order: 10 }),
]

const NOMBRES = [
  'Ana', 'Lucía', 'Sofía', 'Valentina', 'Martina', 'Camila', 'Florencia', 'Agustina', 'Micaela', 'Victoria',
  'Paula', 'Carolina', 'Natalia', 'Romina', 'Belén', 'Josefina', 'Inés', 'María José', 'Emilia', 'Julieta',
  'Lorena', 'Gabriela', 'Daniela', 'Fernanda', 'Rocío', 'Milagros', 'Antonella', 'Catalina', 'Renata', 'Pilar',
]
const APELLIDOS = [
  'Rodríguez', 'González', 'Fernández', 'López', 'Martínez', 'Pérez', 'García', 'Sánchez', 'Silva', 'Pereira',
  'Méndez', 'Núñez', 'Álvarez', 'Castro', 'Suárez', 'Ramos', 'Sosa', 'Acosta', 'Benítez', 'Olivera',
  'Cabrera', 'Ferreira', 'Díaz', 'Romero', 'Torres', 'Vázquez', 'Morales', 'Ortiz', 'Viera', 'Techera',
]
const NOTAS = [
  'Prefiere turnos de tarde.',
  'Ojos sensibles: usar parches de gel.',
  'Le gusta el efecto ojo de gato.',
  'Viene cada 3 semanas para el service.',
  'Pidió probar volumen en la próxima.',
  '',
  '',
]

/** Generador pseudoaleatorio con semilla: los datos de prueba son siempre los mismos. */
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
}

export function generateDemoClients(count = 200): Client[] {
  const r = rng(42)
  const pick = <T,>(arr: readonly T[]) => arr[Math.floor(r() * arr.length)]
  const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, '')
  const out: Client[] = []
  for (let i = 0; i < count; i++) {
    const nombre = pick(NOMBRES)
    const apellido = pick(APELLIDOS)
    const day = new Date(2026, 11, 15 - Math.floor(r() * 400))
    const created = new Date(day.getTime() - Math.floor(r() * 300) * 86400000)
    const values: ClientValues = {
      nombre,
      apellido,
      email: r() < 0.9 ? `${slug(nombre)}.${slug(apellido)}${i}@ejemplo.com` : '',
      telefono: r() < 0.85 ? `09${Math.floor(1 + r() * 9)} ${String(Math.floor(r() * 1000)).padStart(3, '0')} ${String(Math.floor(r() * 1000)).padStart(3, '0')}` : '',
      servicio: pick(['Clásicas', 'Volumen', 'Híbridas', 'Lifting', 'Micro', 'Volumen', 'Clásicas']),
      ultima_visita: day.toISOString().slice(0, 10),
      sellos: Math.floor(r() * 11),
      alergias: r() < 0.15 ? [pick(['Látex', 'Cianoacrilato', 'Parches de gel'])] : [],
      activa: r() < 0.8,
      notas: pick(NOTAS),
    }
    out.push({ id: `demo-${i + 1}`, values, createdAt: created.toISOString(), updatedAt: day.toISOString() })
  }
  return out
}

const ROLE_KEY = 'demo-role'
const delay = (ms = 250) => new Promise((res) => setTimeout(res, ms))

/** Datos en memoria (se reinician al recargar). Permite cambiar de rol para probar ambas vistas. */
export class DemoRepo implements DataRepo {
  readonly kind = 'demo' as const
  readonly sheetUrl = undefined
  private clients = generateDemoClients()

  get role(): Role {
    return (localStorage.getItem(ROLE_KEY) as Role) === 'lector' ? 'lector' : 'admin'
  }
  set role(r: Role) {
    localStorage.setItem(ROLE_KEY, r)
  }

  async load(): Promise<LoadResult> {
    await delay()
    return {
      fields: DEMO_SCHEMA,
      clients: this.clients.map((c) => ({ ...c, values: { ...c.values } })),
      role: this.role,
      needsSetup: false,
      pending: { missingSheets: [], missingColumns: [], rowsWithoutId: 0 },
    }
  }

  private assertAdmin() {
    if (this.role !== 'admin') throw new AppError('forbidden', 'Tu cuenta es de solo lectura.', 403)
  }

  async create(values: ClientValues): Promise<Client> {
    await delay()
    this.assertAdmin()
    const now = nowIso()
    const c: Client = { id: newId(), values: { ...values }, createdAt: now, updatedAt: now }
    this.clients.push(c)
    return c
  }

  async update(id: string, values: ClientValues): Promise<Client> {
    await delay()
    this.assertAdmin()
    const i = this.clients.findIndex((c) => c.id === id)
    if (i < 0) throw new AppError('conflict', 'La ficha ya no existe.')
    this.clients[i] = { ...this.clients[i], values: { ...values }, updatedAt: nowIso() }
    return this.clients[i]
  }

  async remove(id: string): Promise<void> {
    await delay()
    this.assertAdmin()
    this.clients = this.clients.filter((c) => c.id !== id)
  }

  async sync(): Promise<void> {
    await delay()
  }
}
