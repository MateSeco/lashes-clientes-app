import type { Role } from '../types'
import { normalize, slugify } from '../text'
import type { Row } from './rows'

export const USERS_HEADERS = ['email', 'rol'] as const

/** Filas de `_usuarios` → mapa email → rol. */
export function parseUsers(rows: Row[] | undefined): Map<string, Role> {
  const map = new Map<string, Role>()
  if (!rows || rows.length < 2) return map
  const header = rows[0].map((h) => slugify(String(h ?? '')))
  const iEmail = header.indexOf('email')
  const iRole = header.indexOf('rol')
  if (iEmail < 0) return map
  for (const row of rows.slice(1)) {
    const email = normalize(row[iEmail])
    if (!email) continue
    const rol = normalize(iRole >= 0 ? row[iRole] : '')
    map.set(email, rol === 'admin' || rol === 'administrador' ? 'admin' : 'lector')
  }
  return map
}

/** Quien no figura en `_usuarios` es lector. La seguridad real la impone Drive. */
export function resolveRole(email: string, users: Map<string, Role>): Role {
  return users.get(normalize(email)) ?? 'lector'
}

export function hasAnyAdmin(users: Map<string, Role>): boolean {
  return [...users.values()].includes('admin')
}
