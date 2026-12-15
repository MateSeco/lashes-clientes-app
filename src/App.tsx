import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { config, isConfigured } from './config'
import type { Client, ClientValues, Service, ServiceKey } from './types'
import type { DataRepo, LoadResult } from './data/repo'
import { hasPending } from './data/repo'
import { SheetsRepo } from './data/sheetsRepo'
import { toAppError, type AppError } from './data/errors'
import { getSession, getToken, hasWriteScope, initAuth, preloadGoogle, signIn, signOut, type Session } from './auth/google'
import { MainView } from './ui/MainView'
import { LoadingScreen, LoginScreen, MessageScreen } from './ui/screens'
import { Toasts } from './ui/components/Toasts'
import { ConfirmDialog } from './ui/components/ConfirmDialog'
import { toast } from './ui/toast'

type Phase =
  | { name: 'starting' }
  | { name: 'unconfigured' }
  | { name: 'signed-out'; error?: string }
  | { name: 'loading' }
  | { name: 'no-access'; code: 'forbidden' | 'not_found' }
  | { name: 'setup' }
  | { name: 'ready' }
  | { name: 'error'; message: string }

const STALE_MS = 5 * 60 * 1000
const B = config.brand

export function App() {
  const repo = useMemo<DataRepo>(() => new SheetsRepo(config.spreadsheetId, getToken, () => getSession()?.email ?? ''), [])
  const [phase, setPhase] = useState<Phase>(isConfigured ? { name: 'starting' } : { name: 'unconfigured' })
  const [data, setData] = useState<LoadResult | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [expired, setExpired] = useState(false)
  const [busy, setBusy] = useState(false)
  const lastLoad = useRef(0)
  const hasData = useRef(false)
  /** Evita dos sincronizaciones a la vez (por ejemplo, una recarga manual justo cuando la app vuelve a primer plano). */
  const syncing = useRef(false)
  /** Drive no la deja escribir: se avisa una vez y no se reintenta la sincronización automática en cada recarga. */
  const syncBlocked = useRef(false)

  const email = session?.email ?? ''
  const canWriteNow = () => hasWriteScope()

  // ---------- Carga ----------
  const load = useCallback(
    async (silent = false): Promise<boolean> => {
      if (!silent && !hasData.current) setPhase({ name: 'loading' })
      setRefreshing(true)
      try {
        let result = await repo.load()
        // La admin con permiso de escritura sincroniza sola columnas nuevas o filas sin id.
        const autoSync =
          !result.needsSetup && result.role === 'admin' && hasPending(result.pending) && canWriteNow() && !syncing.current && !syncBlocked.current
        if (autoSync) {
          syncing.current = true
          try {
            let synced = false
            try {
              await repo.sync()
              synced = true
            } catch (e) {
              // Si Drive no la deja escribir (por ejemplo, solo tiene permiso de Lector), puede seguir leyendo la hoja.
              if (toAppError(e).code !== 'forbidden') throw e
              syncBlocked.current = true
              toast('Tu cuenta no puede modificar la hoja en Drive, así que no se sincronizaron los cambios pendientes.', 'error')
            }
            if (synced) {
              result = await repo.load()
              toast('La hoja se sincronizó.', 'success')
            }
          } finally {
            syncing.current = false
          }
        }
        setData(result)
        hasData.current = true
        lastLoad.current = Date.now()
        setPhase(result.needsSetup ? { name: 'setup' } : { name: 'ready' })
        return true
      } catch (e) {
        const err = toAppError(e)
        if (err.code === 'auth') {
          if (hasData.current) setExpired(true)
          else setPhase({ name: 'signed-out' })
        } else if (err.code === 'forbidden' || err.code === 'not_found') {
          setPhase({ name: 'no-access', code: err.code })
        } else if (hasData.current) {
          toast(err.message, 'error')
        } else {
          setPhase({ name: 'error', message: err.message })
        }
        return false
      } finally {
        setRefreshing(false)
      }
    },
    [repo],
  )

  // ---------- Inicio ----------
  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    if (!isConfigured) return
    preloadGoogle().catch(() => {})
    initAuth()
      .then((s) => {
        if (s) {
          setSession(s)
          load()
        } else setPhase({ name: 'signed-out' })
      })
      .catch((e) => setPhase({ name: 'signed-out', error: toAppError(e).message }))
  }, [load])

  // Al volver a la app después de un rato, refrescar datos.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && hasData.current && Date.now() - lastLoad.current > STALE_MS) load(true)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [load])

  // ---------- Sesión ----------
  async function doSignIn(opts: { chooseAccount?: boolean } = {}) {
    try {
      const s = await signIn({ ...opts, write: hasWriteScope() })
      setSession(s)
      setExpired(false)
      await load(hasData.current)
    } catch (e) {
      const err = toAppError(e)
      if (expired) toast(err.message, 'error')
      else setPhase({ name: 'signed-out', error: err.message })
    }
  }

  function doSignOut() {
    signOut()
    setSession(null)
    setData(null)
    hasData.current = false
    setPhase({ name: 'signed-out' })
  }

  /** Pide el permiso de edición de Google la primera vez que la admin quiere editar. */
  async function ensureWrite(): Promise<boolean> {
    if (hasWriteScope()) {
      try {
        getToken()
        return true
      } catch {
        setExpired(true)
        return false
      }
    }
    try {
      const s = await signIn({ write: true })
      setSession(s)
      if (!hasWriteScope(s)) {
        toast('Sin el permiso de edición no se pueden guardar cambios.', 'error')
        return false
      }
      return true
    } catch (e) {
      toast(toAppError(e).message, 'error')
      return false
    }
  }

  // ---------- Acciones ----------
  function actionError(e: unknown) {
    const err: AppError = toAppError(e)
    if (err.code === 'auth') return setExpired(true)
    if (err.code === 'forbidden')
      return toast('Tu cuenta no tiene permiso de edición en la hoja. La dueña tiene que darte acceso de Editor.', 'error', 6000)
    toast(err.message, 'error', 5000)
    if (err.code === 'conflict' || err.code === 'needs_sync') load(true)
  }

  async function create(values: ClientValues): Promise<Client | null> {
    try {
      const c = await repo.create(values)
      setData((d) => d && { ...d, clients: [...d.clients, c] })
      toast('Ficha guardada.', 'success')
      return c
    } catch (e) {
      actionError(e)
      return null
    }
  }

  async function update(id: string, values: ClientValues): Promise<Client | null> {
    try {
      const c = await repo.update(id, values)
      setData((d) => d && { ...d, clients: d.clients.map((x) => (x.id === id ? c : x)) })
      toast('Cambios guardados.', 'success')
      return c
    } catch (e) {
      actionError(e)
      return null
    }
  }

  async function setActive(id: string, active: boolean): Promise<boolean> {
    try {
      const c = await repo.setActive(id, active)
      setData((d) => d && { ...d, clients: d.clients.map((x) => (x.id === id ? c : x)) })
      toast(active ? 'Ficha reactivada.' : 'Ficha desactivada.', 'success')
      return true
    } catch (e) {
      actionError(e)
      return false
    }
  }

  async function createService(type: ServiceKey, clientId: string, values: ClientValues): Promise<Service | null> {
    try {
      const s = await repo.createService(type, clientId, values)
      setData((d) => d && { ...d, services: [...d.services, s] })
      toast('Servicio guardado.', 'success')
      return s
    } catch (e) {
      actionError(e)
      return null
    }
  }

  async function updateService(type: ServiceKey, id: string, values: ClientValues): Promise<Service | null> {
    try {
      const s = await repo.updateService(type, id, values)
      setData((d) => d && { ...d, services: d.services.map((x) => (x.type === type && x.id === id ? s : x)) })
      toast('Cambios guardados.', 'success')
      return s
    } catch (e) {
      actionError(e)
      return null
    }
  }

  async function removeService(type: ServiceKey, id: string): Promise<boolean> {
    try {
      await repo.removeService(type, id)
      setData((d) => d && { ...d, services: d.services.filter((x) => !(x.type === type && x.id === id)) })
      toast('Servicio eliminado.', 'success')
      return true
    } catch (e) {
      actionError(e)
      return false
    }
  }

  /** Ejecuta un cambio en `_usuarios` y vuelve a leer la hoja para mostrar el estado real. */
  async function changeUsers(action: () => Promise<void>, done: string): Promise<boolean> {
    try {
      await action()
      // Primero se vuelve a leer la hoja y recién después se avisa: así el diálogo ya tiene la lista al día y deja de
      // estar ocupado justo cuando aparece el aviso (si no, el formulario se vaciaba mientras se escribía la cuenta siguiente).
      if (await load(true)) toast(done, 'success')
      else toast('Se guardó el cambio, pero no se pudo actualizar la lista. Tocá Actualizar.', 'error', 6000)
      return true
    } catch (e) {
      actionError(e)
      return false
    }
  }
  const addUser = (email: string, role: 'admin' | 'lector') =>
    changeUsers(() => repo.addUser(email, role), role === 'admin' ? 'Admin agregada.' : 'Lectora agregada a la lista.')
  const setUserRole = (email: string, role: 'admin' | 'lector') => changeUsers(() => repo.setUserRole(email, role), 'Rol actualizado.')
  const removeUser = (email: string) => changeUsers(() => repo.removeUser(email), 'Cuenta quitada de la lista.')

  async function sync() {
    if (syncing.current || !(await ensureWrite())) return
    syncing.current = true
    setBusy(true)
    try {
      await repo.sync()
      toast('Hoja configurada y sincronizada.', 'success')
      await load(true)
    } catch (e) {
      actionError(e)
    } finally {
      syncing.current = false
      setBusy(false)
    }
  }

  // ---------- Banners ----------
  let banner: React.ReactNode = null
  if (data?.role === 'admin' && !hasWriteScope(session)) {
    banner = (
      <div className="banner">
        <span>
          Tu cuenta es <b>admin</b>. Para crear o modificar fichas, autorizá el permiso de edición de Google
          {hasPending(data.pending) ? ' (además hay cambios en la hoja para sincronizar)' : ''}.
        </span>
        <button className="btn btn--primary btn--sm" onClick={async () => (await ensureWrite()) && load(true)}>
          Autorizar edición
        </button>
      </div>
    )
  }

  // ---------- Render ----------
  let screen: React.ReactNode
  switch (phase.name) {
    case 'starting':
    case 'loading':
      screen = <LoadingScreen text={phase.name === 'loading' ? `Cargando ${B.entityPlural}…` : 'Abriendo…'} />
      break
    case 'unconfigured':
      screen = (
        <MessageScreen title="Falta configurar la app">
          {import.meta.env.DEV ? (
            <p>
              Para correr la app en tu computadora, copiá <i>.env.example</i> a <i>.env.local</i> y completá <i>VITE_GOOGLE_CLIENT_ID</i> y{' '}
              <i>VITE_SPREADSHEET_ID</i>.
            </p>
          ) : (
            <p>La app todavía no está conectada a la hoja de datos. Avisale a quien la administra.</p>
          )}
        </MessageScreen>
      )
      break
    case 'signed-out':
      screen = <LoginScreen error={phase.error} onSignIn={() => doSignIn()} />
      break
    case 'no-access':
      screen = (
        <MessageScreen title="Sin acceso a la hoja">
          <p>
            La cuenta <b>{email}</b> no puede abrir la hoja de {B.entityPlural}.
          </p>
          <p>Pedile a la administradora que te la comparta desde Google Drive y volvé a intentar.</p>
          {phase.code === 'not_found' && (
            <p className="muted-on-dark">Si el problema sigue, revisá que el ID de la hoja configurado en la app sea correcto.</p>
          )}
          <div className="row-actions">
            <button className="btn btn--primary" onClick={() => load()}>
              Reintentar
            </button>
            <button className="btn btn--outline-dark" onClick={() => doSignIn({ chooseAccount: true })}>
              Usar otra cuenta
            </button>
          </div>
        </MessageScreen>
      )
      break
    case 'setup':
      screen = (
        <MessageScreen title="Preparar la hoja">
          <p>La hoja de datos todavía no está configurada para la app.</p>
          <p>
            Si sos la administradora, tocá <b>Configurar hoja</b>: se crean las pestañas <i>Clientes</i>, una por cada tipo
            de servicio (<i>Lifting</i>, <i>Laminado</i>, <i>Henna</i>, <i>Alisado</i>, <i>Micropigmentacion</i>),{' '}
            <i>_campos</i> y <i>_usuarios</i>, y tu cuenta ({email}) queda como admin.
          </p>
          <div className="row-actions">
            <button className="btn btn--primary" onClick={sync} disabled={busy}>
              {busy ? 'Configurando…' : 'Configurar hoja'}
            </button>
            <button className="btn btn--outline-dark" onClick={doSignOut}>
              Cerrar sesión
            </button>
          </div>
        </MessageScreen>
      )
      break
    case 'error':
      screen = (
        <MessageScreen title="Algo salió mal">
          <p>{phase.message}</p>
          <div className="row-actions">
            <button className="btn btn--primary" onClick={() => load()}>
              Reintentar
            </button>
          </div>
        </MessageScreen>
      )
      break
    case 'ready':
      screen = data && (
        <MainView
          data={data}
          email={email}
          refreshing={refreshing}
          sheetUrl={repo.sheetUrl}
          banner={banner}
          ensureWrite={ensureWrite}
          onCreate={create}
          onUpdate={update}
          onSetActive={setActive}
          onCreateService={createService}
          onUpdateService={updateService}
          onRemoveService={removeService}
          onAddUser={addUser}
          onSetUserRole={setUserRole}
          onRemoveUser={removeUser}
          onRefresh={() => load(true)}
          onSync={sync}
          onSignOut={doSignOut}
        />
      )
      break
  }

  return (
    <>
      {screen}
      {expired && (
        <ConfirmDialog
          title="Tu sesión venció"
          confirmLabel="Volver a entrar"
          onConfirm={() => doSignIn()}
          onCancel={() => setExpired(false)}
        >
          Por seguridad, Google pide volver a entrar cada hora.
        </ConfirmDialog>
      )}
      <Toasts />
    </>
  )
}
