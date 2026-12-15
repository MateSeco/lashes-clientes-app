import type { Client, ClientValues, FieldDef, Role, Service, ServiceKey } from '../types'
import { DEFAULT_SCHEMA } from './schema'
import { SERVICE_LIST, SERVICE_TYPES, nextServiceId, serviceSchemas } from './entities'
import { newId, nowIso } from './rows'
import { AppError } from './errors'
import { todayIso } from '../format'
import type { DataRepo, LoadResult } from './repo'

/** El demo usa los mismos campos que la hoja real, así se ve exactamente cómo va a quedar. */
export const DEMO_SCHEMA: FieldDef[] = DEFAULT_SCHEMA
const DEMO_SERVICE_SCHEMAS = serviceSchemas(undefined)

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
const DATOS = [
  'Prefiere turnos de tarde.',
  'Ojos sensibles: usar parches de gel.',
  'Le gusta el efecto ojo de gato.',
  'Alergia al látex.',
  'Viene siempre con una amiga.',
  '',
  '',
]
const MOLDES = ['S', 'M', 'L', 'M+']
const COLORES = ['Marrón', 'Negro', 'Castaño', 'Chocolate']
const PRODUCTOS = ['Keratina', 'Botox capilar', 'Tanino']

/** Generador pseudoaleatorio con semilla: los datos de prueba son siempre los mismos. */
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
}

const isoDay = (d: Date) => todayIso(d) // fecha local, sin corrimientos por zona horaria

export function generateDemoClients(count = 200): Client[] {
  const r = rng(42)
  const pick = <T,>(arr: readonly T[]) => arr[Math.floor(r() * arr.length)]
  const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, '')
  const out: Client[] = []
  for (let i = 0; i < count; i++) {
    const nombre = `${pick(NOMBRES)} ${pick(APELLIDOS)}`
    const day = new Date(2026, 11, 15 - Math.floor(r() * 400))
    const created = new Date(day.getTime() - Math.floor(r() * 300) * 86400000)
    const values: ClientValues = {
      nombre,
      celular:
        r() < 0.9
          ? `09${Math.floor(1 + r() * 9)} ${String(Math.floor(r() * 1000)).padStart(3, '0')} ${String(Math.floor(r() * 1000)).padStart(3, '0')}`
          : '',
      instagram: r() < 0.7 ? `@${slug(nombre)}${Math.floor(r() * 99)}` : '',
      fecha_de_nacimiento: isoDay(new Date(1970 + Math.floor(r() * 40), Math.floor(r() * 12), 1 + Math.floor(r() * 28))),
      datos_importantes: pick(DATOS),
    }
    out.push({
      id: `demo-${i + 1}`,
      values,
      createdAt: created.toISOString(),
      updatedAt: day.toISOString(),
      active: r() < 0.9,
    })
  }
  return out
}

/** Entre 0 y 4 servicios por clienta, con ids incrementales por tipo (LIF-0001, LAM-0001…). */
export function generateDemoServices(clients: Client[]): Service[] {
  const r = rng(7)
  const pick = <T,>(arr: readonly T[]) => arr[Math.floor(r() * arr.length)]
  const mins = () => 5 * (2 + Math.floor(r() * 7)) // 10–40 min
  const counters = {} as Record<ServiceKey, number>
  const out: Service[] = []
  for (const c of clients) {
    const n = Math.floor(r() * 5)
    for (let k = 0; k < n; k++) {
      const t = pick(SERVICE_LIST)
      counters[t.key] = (counters[t.key] ?? 0) + 1
      const date = new Date(2026, 11, 15 - Math.floor(r() * 365))
      const extra: Record<ServiceKey, ClientValues> = {
        lifting: { molde_paso_1: pick(MOLDES), tiempo_paso_1: mins(), molde_paso_2: pick(MOLDES), tiempo_paso_2: mins() },
        laminado: { tiempo_paso_1: mins(), tiempo_paso_2: mins() },
        henna: { color: pick(COLORES), tiempo: mins() },
        alisado: { producto: pick(PRODUCTOS), tiempo_de_accion: mins(), temperatura_plancha: pick([180, 200, 210, 230]) },
        micropigmentacion: { aguja: pick(['1RL', '3RL', '5RL']), color: pick(COLORES) },
      }
      out.push({
        id: `${t.prefix}-${String(counters[t.key]).padStart(4, '0')}`,
        type: t.key,
        clientId: c.id,
        values: { fecha: isoDay(date), ...extra[t.key], resultado: 6 + Math.floor(r() * 5) },
        createdAt: date.toISOString(),
        updatedAt: date.toISOString(),
      })
    }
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
  private services = generateDemoServices(this.clients)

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
      serviceSchemas: DEMO_SERVICE_SCHEMAS,
      services: this.services.map((s) => ({ ...s, values: { ...s.values } })),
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
    const c: Client = { id: newId(), values: { ...values }, createdAt: now, updatedAt: now, active: true }
    this.clients.push(c)
    return c
  }

  private clientIndex(id: string): number {
    const i = this.clients.findIndex((c) => c.id === id)
    if (i < 0) throw new AppError('conflict', 'La ficha ya no existe.')
    return i
  }

  async update(id: string, values: ClientValues): Promise<Client> {
    await delay()
    this.assertAdmin()
    const i = this.clientIndex(id)
    this.clients[i] = { ...this.clients[i], values: { ...values }, updatedAt: nowIso() }
    return this.clients[i]
  }

  async setActive(id: string, active: boolean): Promise<Client> {
    await delay()
    this.assertAdmin()
    const i = this.clientIndex(id)
    this.clients[i] = { ...this.clients[i], active, updatedAt: nowIso() }
    return this.clients[i]
  }

  async createService(type: ServiceKey, clientId: string, values: ClientValues): Promise<Service> {
    await delay()
    this.assertAdmin()
    this.clientIndex(clientId)
    const now = nowIso()
    const id = nextServiceId(SERVICE_TYPES[type].prefix, this.services.filter((s) => s.type === type).map((s) => s.id))
    const s: Service = { id, type, clientId, values: { ...values }, createdAt: now, updatedAt: now }
    this.services.push(s)
    return s
  }

  async updateService(type: ServiceKey, id: string, values: ClientValues): Promise<Service> {
    await delay()
    this.assertAdmin()
    const i = this.services.findIndex((s) => s.type === type && s.id === id)
    if (i < 0) throw new AppError('conflict', 'El servicio ya no existe.')
    this.services[i] = { ...this.services[i], values: { ...values }, updatedAt: nowIso() }
    return this.services[i]
  }

  async removeService(type: ServiceKey, id: string): Promise<void> {
    await delay()
    this.assertAdmin()
    this.services = this.services.filter((s) => !(s.type === type && s.id === id))
  }

  async sync(): Promise<void> {
    await delay()
  }
}
