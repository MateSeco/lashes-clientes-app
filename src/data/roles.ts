import type { Role, UserEntry } from '../types'
import { normalize, slugify } from '../text'
import type { Row } from './rows'

export const USERS_HEADERS = ['email', 'rol'] as const

const ADMIN_WORDS = ['admin', 'administrador', 'administradora']
const DEVELOPER_WORDS = ['desarrollador', 'desarrolladora', 'developer', 'dev']

/** Distancia de edición entre dos palabras (cuántas letras hay que agregar, quitar o cambiar). */
function editDistance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    prev = cur
  }
  return prev[b.length]
}

/**
 * La palabra del rol se acepta si es una de las conocidas o se parece mucho (un error de tipeo: "desarolador"), para que
 * equivocarse en esa celda no deje a la admin como lectora. Las palabras cortas no toleran errores, y cualquier otro texto
 * ("admin - baja") es lector: ante la duda no se da acceso de edición.
 */
function isOneOf(rol: string, words: string[]): boolean {
  return words.some((w) => editDistance(rol, w) <= Math.min(2, Math.floor(w.length / 5)))
}
const isAdminWord = (rol: string) => isOneOf(rol, ADMIN_WORDS)
const isDeveloperWord = (rol: string) => isOneOf(rol, DEVELOPER_WORDS)

/** Filas de `_usuarios` → mapa email → rol normalizado. Si un email figura más de una vez, gana la última fila. */
function lastRoleByEmail(rows: Row[] | undefined): Map<string, string> {
  const map = new Map<string, string>()
  if (!rows || rows.length < 2) return map
  const header = rows[0].map((h) => slugify(String(h ?? '')))
  const iEmail = header.indexOf('email')
  const iRole = header.indexOf('rol')
  if (iEmail < 0) return map
  for (const row of rows.slice(1)) {
    const email = normalize(row[iEmail])
    if (email) map.set(email, normalize(iRole >= 0 ? row[iRole] : ''))
  }
  return map
}

/** Filas de `_usuarios` → mapa email → rol. `desarrollador` también es admin. */
export function parseUsers(rows: Row[] | undefined): Map<string, Role> {
  const map = new Map<string, Role>()
  for (const [email, rol] of lastRoleByEmail(rows)) {
    map.set(email, isAdminWord(rol) || isDeveloperWord(rol) ? 'admin' : 'lector')
  }
  return map
}

/** Emails con rol `desarrollador`: son los únicos a quienes la app les muestra el enlace para abrir la hoja. */
export function parseDevelopers(rows: Row[] | undefined): Set<string> {
  return new Set([...lastRoleByEmail(rows)].filter(([, rol]) => isDeveloperWord(rol)).map(([email]) => email))
}

/** Las cuentas que figuran en `_usuarios`, en el orden de la hoja y con el rol que rige para cada una. */
export function listUsers(rows: Row[] | undefined): UserEntry[] {
  return [...lastRoleByEmail(rows)].map(([email, rol]) => ({
    email,
    role: isDeveloperWord(rol) ? 'desarrollador' : isAdminWord(rol) ? 'admin' : 'lector',
  }))
}

/** Validación básica de un correo (no comprueba que exista ni que sea una cuenta de Google). */
export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
}

/** Quien no figura en `_usuarios` es lector. La seguridad real la impone Drive. */
export function resolveRole(email: string, users: Map<string, Role>): Role {
  return users.get(normalize(email)) ?? 'lector'
}

export function hasAnyAdmin(users: Map<string, Role>): boolean {
  return [...users.values()].includes('admin')
}
