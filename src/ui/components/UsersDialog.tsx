import { useState } from 'react'
import { Trash2, X } from 'lucide-react'
import type { UserEntry } from '../../types'
import { isValidEmail } from '../../data/roles'
import { ConfirmDialog } from './ConfirmDialog'

type Assignable = 'admin' | 'lector'

interface Props {
  users: UserEntry[]
  /** Correo de quien está usando la app. */
  currentEmail: string
  /** Antes de cambiar algo: asegura el permiso de escritura (puede abrir el login de Google). */
  ensureWrite: () => Promise<boolean>
  onAdd: (email: string, role: Assignable) => Promise<boolean>
  onSetRole: (email: string, role: Assignable) => Promise<boolean>
  onRemove: (email: string) => Promise<boolean>
  onClose: () => void
}

const ROLE_LABEL: Record<Assignable, string> = { admin: 'Admin', lector: 'Solo lectura' }

/**
 * Lista de cuentas de la pestaña `_usuarios`. Define qué botones ve cada una; el acceso a los datos lo da Google Drive
 * (Compartir), y esta pantalla no lo cambia.
 */
export function UsersDialog({ users, currentEmail, ensureWrite, onAdd, onSetRole, onRemove, onClose }: Props) {
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Assignable>('lector')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [toRemove, setToRemove] = useState<UserEntry | null>(null)
  const [toDemote, setToDemote] = useState<UserEntry | null>(null)
  const me = currentEmail.trim().toLowerCase()

  async function add(e: React.FormEvent) {
    e.preventDefault()
    const clean = email.trim().toLowerCase()
    if (!isValidEmail(clean)) return setError('Escribí un correo válido, por ejemplo nombre@gmail.com.')
    if (users.some((u) => u.email === clean)) return setError('Ese correo ya figura en la lista.')
    setError('')
    if (!(await ensureWrite())) return
    setBusy(true)
    const ok = await onAdd(clean, role)
    setBusy(false)
    if (ok) setEmail('')
  }

  async function changeRole(u: UserEntry, next: Assignable) {
    if (!(await ensureWrite())) return
    // Sacarle el rol de admin es una baja: pide confirmación (igual que quitarla de la lista).
    if (u.role === 'admin' && next === 'lector') return setToDemote(u)
    setBusy(true)
    await onSetRole(u.email, next)
    setBusy(false)
  }

  async function confirmDemote() {
    if (!toDemote) return
    setBusy(true)
    await onSetRole(toDemote.email, 'lector')
    setBusy(false)
    setToDemote(null) // si falló, el aviso lo explica; repetirlo igual no lo arregla
  }

  async function confirmRemove() {
    if (!toRemove) return
    setBusy(true)
    await onRemove(toRemove.email)
    setBusy(false)
    setToRemove(null)
  }

  return (
    <>
      <div className="overlay overlay--center" onClick={onClose}>
        <div className="sheet" role="dialog" aria-modal="true" aria-label="Usuarios" onClick={(e) => e.stopPropagation()}>
          <header className="sheet__head">
            <h2>Usuarios</h2>
            <button type="button" className="icon-btn" aria-label="Cerrar" onClick={onClose}>
              <X size={22} />
            </button>
          </header>

          <div className="sheet__body">
            <p className="muted">
              Acá se define qué ve y qué puede hacer cada cuenta en la app. <b>No da ni quita acceso a los datos:</b> para eso, la
              hoja tiene que estar compartida con la cuenta en Google Drive (como Editor si es admin, como Lector si es de solo
              lectura). Quien no figura en la lista entra como solo lectura si la hoja está compartida con ella.
            </p>

            <ul className="users">
              {users.map((u) => {
                const locked = u.role === 'desarrollador' || u.email === me
                return (
                  <li key={u.email} className="users__row">
                    <span className="users__email">{u.email}</span>
                    {u.role === 'desarrollador' ? (
                      <span className="chip chip--static chip--sm">Desarrollador</span>
                    ) : u.email === me ? (
                      <span className="chip chip--static chip--sm">Vos · {ROLE_LABEL[u.role as Assignable]}</span>
                    ) : (
                      <select
                        className="input users__role"
                        aria-label={`Rol de ${u.email}`}
                        value={u.role}
                        disabled={busy}
                        onChange={(e) => changeRole(u, e.target.value as Assignable)}
                      >
                        {(['admin', 'lector'] as const).map((r) => (
                          <option key={r} value={r}>
                            {ROLE_LABEL[r]}
                          </option>
                        ))}
                      </select>
                    )}
                    {!locked && (
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Quitar a ${u.email}`}
                        disabled={busy}
                        onClick={async () => (await ensureWrite()) && setToRemove(u)}
                      >
                        <Trash2 size={20} />
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>

            <form className="users__add" onSubmit={add} noValidate>
              <h3>Agregar una cuenta</h3>
              <input
                className="input"
                type="email"
                inputMode="email"
                autoCapitalize="none"
                autoCorrect="off"
                placeholder="correo@gmail.com"
                aria-label="Correo de la cuenta"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value)
                  setError('')
                }}
              />
              <div className="users__add-row">
                <select className="input users__role" aria-label="Rol de la cuenta nueva" value={role} onChange={(e) => setRole(e.target.value as Assignable)}>
                  {(['lector', 'admin'] as const).map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABEL[r]}
                    </option>
                  ))}
                </select>
                <button type="submit" className="btn btn--primary" disabled={busy}>
                  {busy ? 'Un momento…' : 'Agregar'}
                </button>
              </div>
              {error && (
                <p className="field__error" role="alert">
                  {error}
                </p>
              )}
            </form>
          </div>
        </div>
      </div>

      {toDemote && (
        <ConfirmDialog
          title={`¿Dejar a ${toDemote.email} como solo lectura?`}
          confirmLabel="Dejar como solo lectura"
          danger
          busy={busy}
          onConfirm={confirmDemote}
          onCancel={() => setToDemote(null)}
        >
          Deja de ser admin: ya no va a poder crear ni modificar nada. Si la hoja sigue compartida con ella en Drive, va a
          poder ver los datos.
        </ConfirmDialog>
      )}

      {toRemove && (
        <ConfirmDialog
          title={`¿Quitar a ${toRemove.email}?`}
          confirmLabel="Quitar"
          danger
          busy={busy}
          onConfirm={confirmRemove}
          onCancel={() => setToRemove(null)}
        >
          {toRemove.role === 'admin'
            ? 'Deja de ser admin: ya no va a poder modificar nada. Si la hoja sigue compartida con ella en Drive, va a poder ver los datos como solo lectura.'
            : 'Se quita de esta lista. Si la hoja sigue compartida con ella en Drive, va a poder entrar igual como solo lectura: para cortar el acceso hay que quitarla desde Compartir en Drive.'}
        </ConfirmDialog>
      )}
    </>
  )
}
