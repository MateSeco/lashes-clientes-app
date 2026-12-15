import type { ReactNode } from 'react'
import { LogIn } from 'lucide-react'
import { config } from '../config'
import { brandImg } from './hooks'

const HIGHLIGHTS = ['arco', 'trenza', 'corazon', 'labios', 'ojo']

/** Pantalla de marca (fondo negro, logo) usada para login, carga y mensajes. */
export function BrandScreen({ title, children }: { title?: string; children?: ReactNode }) {
  return (
    <div className="brand-screen">
      <img className="brand-screen__logo" src={brandImg('logo')} alt={config.brand.name} width={168} height={168} />
      <h1 className="brand-screen__title">{title ?? config.brand.name}</h1>
      <div className="brand-screen__body">{children}</div>
      <div className="brand-screen__icons" aria-hidden="true">
        {HIGHLIGHTS.map((n) => (
          <img key={n} src={brandImg(n)} alt="" width={56} height={56} />
        ))}
      </div>
    </div>
  )
}

export function LoginScreen({ error, onSignIn }: { error?: string; onSignIn: () => void }) {
  return (
    <BrandScreen>
      <p className="brand-screen__lead">Registro de {config.brand.entityPlural}</p>
      <button className="btn btn--primary btn--xl" onClick={onSignIn}>
        <LogIn size={22} aria-hidden="true" /> Entrar con Google
      </button>
      {error && <p className="brand-screen__error">{error}</p>}
      <p className="brand-screen__hint">Usá la cuenta de Google con la que te compartieron la hoja de {config.brand.entityPlural}.</p>
    </BrandScreen>
  )
}

export function LoadingScreen({ text = 'Cargando…' }: { text?: string }) {
  return (
    <BrandScreen>
      <div className="loader" aria-hidden="true" />
      <p className="brand-screen__lead">{text}</p>
    </BrandScreen>
  )
}

export function MessageScreen({ title, children }: { title: string; children: ReactNode }) {
  return (
    <BrandScreen title={title}>
      <div className="brand-screen__msg">{children}</div>
    </BrandScreen>
  )
}
