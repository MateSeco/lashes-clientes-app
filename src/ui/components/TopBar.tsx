import { useEffect, useRef, useState } from 'react'
import { Eye, ExternalLink, LogOut, RefreshCw, Shield, Users, Wrench } from 'lucide-react'
import type { Role } from '../../types'
import { brandImg } from '../hooks'

interface Props {
  brandName: string
  subtitle: string
  role: Role
  email: string
  refreshing: boolean
  sheetUrl?: string
  onRefresh: () => void
  onSync?: () => void
  onUsers?: () => void
  onSignOut?: () => void
}

export function TopBar({ brandName, subtitle, role, email, refreshing, sheetUrl, onRefresh, onSync, onUsers, onSignOut }: Props) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [open])

  return (
    <header className="topbar">
      <div className="topbar__brand">
        <img src={brandImg('logo')} alt="" width={40} height={40} />
        <div>
          <div className="topbar__name">{brandName}</div>
          <div className="topbar__sub">{subtitle}</div>
        </div>
      </div>
      <div className="topbar__right">
        <span className={`role-badge role-badge--${role}`}>
          {role === 'admin' ? <Shield size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
          {role === 'admin' ? 'Admin' : 'Solo lectura'}
        </span>
        <button className="icon-btn icon-btn--dark" aria-label="Actualizar datos" onClick={onRefresh} disabled={refreshing}>
          <RefreshCw size={22} className={refreshing ? 'spin' : ''} />
        </button>
        <div className="menu" ref={ref}>
          <button className="user-btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            {(email[0] ?? '?').toUpperCase()}
          </button>
          {open && (
            <div className="menu__pop" role="menu">
              <div className="menu__email">{email}</div>
              {role === 'admin' && sheetUrl && (
                <a className="menu__item" role="menuitem" href={sheetUrl} target="_blank" rel="noreferrer">
                  <ExternalLink size={18} /> Abrir la hoja en Google Sheets
                </a>
              )}
              {role === 'admin' && onUsers && (
                <button className="menu__item" role="menuitem" onClick={() => (setOpen(false), onUsers())}>
                  <Users size={18} /> Usuarios
                </button>
              )}
              {role === 'admin' && onSync && (
                <button className="menu__item" role="menuitem" onClick={() => (setOpen(false), onSync())}>
                  <Wrench size={18} /> Sincronizar hoja
                </button>
              )}
              {onSignOut && (
                <button className="menu__item" role="menuitem" onClick={() => (setOpen(false), onSignOut())}>
                  <LogOut size={18} /> Cerrar sesión
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
