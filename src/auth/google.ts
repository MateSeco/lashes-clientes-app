import { config } from '../config'
import { AppError } from '../data/errors'

/**
 * Login con Google (OAuth 2.0 en el navegador, sin servidor).
 * - Popup con Google Identity Services en navegadores normales.
 * - Redirección completa en iPad/iPhone con la app instalada (los popups ahí no son confiables),
 *   o si el popup falla.
 * El token dura ~1 hora; se guarda en sessionStorage (se borra al cerrar la app).
 */

export const SCOPE_READ = 'openid email https://www.googleapis.com/auth/spreadsheets.readonly'
export const SCOPE_WRITE = 'https://www.googleapis.com/auth/spreadsheets'

export interface Session {
  token: string
  expiresAt: number
  scopes: string[]
  email: string
}

const SESSION_KEY = 'auth-session'
const HINT_KEY = 'auth-hint'
const STATE_KEY = 'auth-state'
const GIS_SRC = 'https://accounts.google.com/gsi/client'

let current: Session | null = null

// ---------- Tipos mínimos de Google Identity Services ----------
interface TokenResponse {
  access_token?: string
  expires_in?: number | string
  scope?: string
  error?: string
  error_description?: string
}
interface TokenClient {
  requestAccessToken(overrides?: { prompt?: string; scope?: string; login_hint?: string }): void
}
declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient(cfg: {
            client_id: string
            scope: string
            include_granted_scopes?: boolean
            prompt?: string
            login_hint?: string
            callback: (r: TokenResponse) => void
            error_callback?: (e: { type: string; message?: string }) => void
          }): TokenClient
        }
      }
    }
  }
}

// ---------- Utilidades ----------
function redirectUri(): string {
  return new URL(import.meta.env.BASE_URL, window.location.origin).href
}

function isIosStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean }
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  return ios && (nav.standalone === true || window.matchMedia('(display-mode: standalone)').matches)
}

function useRedirect(): boolean {
  if (config.authMode === 'redirect') return true
  if (config.authMode === 'popup') return false
  return isIosStandalone()
}

function save(s: Session | null) {
  current = s
  if (s) {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(s))
    localStorage.setItem(HINT_KEY, s.email)
  } else sessionStorage.removeItem(SESSION_KEY)
}

async function fetchEmail(token: string): Promise<string> {
  const res = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new AppError('auth', 'No se pudo obtener el email de la cuenta de Google.')
  const data = (await res.json()) as { email?: string }
  return data.email ?? ''
}

async function sessionFromToken(token: string, expiresIn: number, scope: string): Promise<Session> {
  const email = await fetchEmail(token)
  const s: Session = {
    token,
    expiresAt: Date.now() + expiresIn * 1000,
    scopes: scope.split(/\s+/).filter(Boolean),
    email,
  }
  save(s)
  return s
}

// ---------- API pública ----------
let gisPromise: Promise<void> | null = null
/** Precarga la librería de Google para que el popup abra dentro del mismo toque del usuario. */
export function preloadGoogle(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve()
  gisPromise ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = GIS_SRC
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => {
      gisPromise = null
      reject(new AppError('network', 'No se pudo cargar el login de Google. Revisá la conexión.'))
    }
    document.head.appendChild(s)
  })
  return gisPromise
}

/** Al abrir la app: procesa la vuelta de un login por redirección o recupera la sesión guardada. */
export async function initAuth(): Promise<Session | null> {
  const hash = new URLSearchParams(window.location.hash.slice(1))
  if (hash.has('access_token') || hash.has('error')) {
    history.replaceState(null, '', window.location.pathname + window.location.search)
    const expected = sessionStorage.getItem(STATE_KEY)
    sessionStorage.removeItem(STATE_KEY)
    if (hash.get('error')) throw new AppError('auth', 'No se completó el ingreso con Google.')
    if (!expected || hash.get('state') !== expected) throw new AppError('auth', 'Respuesta de login inválida.')
    return sessionFromToken(hash.get('access_token')!, Number(hash.get('expires_in') ?? 3600), hash.get('scope') ?? '')
  }
  const raw = sessionStorage.getItem(SESSION_KEY)
  if (raw) {
    try {
      const s = JSON.parse(raw) as Session
      if (s.expiresAt - 60_000 > Date.now()) {
        current = s
        return s
      }
    } catch {
      /* sesión corrupta: se ignora */
    }
  }
  return null
}

/**
 * Inicia sesión. `write` pide además permiso de edición (solo admin).
 * En modo redirección la página navega a Google y esta promesa no se resuelve.
 */
export async function signIn(opts: { write?: boolean; chooseAccount?: boolean } = {}): Promise<Session> {
  const scope = opts.write ? `${SCOPE_READ} ${SCOPE_WRITE}` : SCOPE_READ
  const hint = current?.email || localStorage.getItem(HINT_KEY) || ''
  const prompt = opts.chooseAccount ? 'select_account' : ''

  if (useRedirect()) return redirectSignIn(scope, prompt, opts.chooseAccount ? '' : hint)

  await preloadGoogle()
  try {
    return await new Promise<Session>((resolve, reject) => {
      const client = window.google!.accounts.oauth2.initTokenClient({
        client_id: config.googleClientId,
        scope,
        include_granted_scopes: true,
        login_hint: opts.chooseAccount ? undefined : hint || undefined,
        callback: (r) => {
          if (r.error || !r.access_token) return reject(new AppError('auth', 'No se completó el ingreso con Google.'))
          sessionFromToken(r.access_token, Number(r.expires_in ?? 3600), r.scope ?? scope).then(resolve, reject)
        },
        error_callback: (e) => reject(new AppError('auth', e.type)),
      })
      client.requestAccessToken({ prompt })
    })
  } catch (e) {
    // Si el navegador bloqueó el popup, se usa la redirección.
    if (e instanceof AppError && e.message === 'popup_failed_to_open') return redirectSignIn(scope, prompt, hint)
    if (e instanceof AppError && e.message === 'popup_closed')
      throw new AppError('auth', 'Se cerró la ventana de Google antes de terminar.')
    throw e
  }
}

function redirectSignIn(scope: string, prompt: string, hint: string): Promise<never> {
  const state = crypto.randomUUID()
  sessionStorage.setItem(STATE_KEY, state)
  const p = new URLSearchParams({
    client_id: config.googleClientId,
    redirect_uri: redirectUri(),
    response_type: 'token',
    scope,
    include_granted_scopes: 'true',
    state,
  })
  if (prompt) p.set('prompt', prompt)
  if (hint) p.set('login_hint', hint)
  window.location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${p}`)
  return new Promise<never>(() => {})
}

export function signOut() {
  save(null)
  localStorage.removeItem(HINT_KEY)
}

export function getSession(): Session | null {
  return current
}

/** Token vigente para llamar a la API; si venció, lanza un error 'auth'. */
export function getToken(): string {
  if (!current || current.expiresAt - 30_000 < Date.now()) throw new AppError('auth', 'Tu sesión venció. Volvé a entrar.')
  return current.token
}

export function hasWriteScope(s: Session | null = current): boolean {
  return !!s?.scopes.includes(SCOPE_WRITE)
}
