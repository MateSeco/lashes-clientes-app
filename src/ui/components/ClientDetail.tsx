import type { ReactNode } from 'react'
import { ChevronLeft, Mail, Pencil, Phone, UserCheck, UserX } from 'lucide-react'
import type { Client, FieldDef } from '../../types'
import { isEmpty } from '../../data/rows'
import { displayName, formatDateTime } from '../../format'
import { Avatar } from './Avatar'
import { FieldView } from './FieldView'

interface Props {
  client: Client
  fields: FieldDef[]
  titleFields: FieldDef[]
  canEdit: boolean
  showBack: boolean
  onBack: () => void
  onEdit: () => void
  /** Baja lógica: la ficha se conserva, con todo su historial de servicios. */
  onDeactivate: () => void
  onReactivate: () => void
  /** Se muestra debajo de los datos (los servicios de la clienta). */
  children?: ReactNode
}

export function ClientDetail({
  client,
  fields,
  titleFields,
  canEdit,
  showBack,
  onBack,
  onEdit,
  onDeactivate,
  onReactivate,
  children,
}: Props) {
  const name = displayName(client, titleFields)
  const email = fields.find((f) => f.type === 'email' && !isEmpty(client.values[f.key]))
  const phone = fields.find((f) => f.type === 'telefono' && !isEmpty(client.values[f.key]))
  const titleKeys = new Set(titleFields.map((f) => f.key))
  const body = fields.filter((f) => !titleKeys.has(f.key))

  return (
    <article className="detail" aria-label={`Ficha de ${name}`}>
      <header className="detail__head">
        {showBack && (
          <button className="icon-btn detail__back" aria-label="Volver a la lista" onClick={onBack}>
            <ChevronLeft size={26} />
          </button>
        )}
        <Avatar name={name} size={72} />
        <div className="detail__title">
          <h2>
            {name}
            {!client.active && <span className="pill pill--no detail__inactive">Inactiva</span>}
          </h2>
          {email && <p className="muted">{String(client.values[email.key])}</p>}
        </div>
      </header>

      <div className="detail__actions">
        {email && (
          <a className="btn btn--soft" href={`mailto:${client.values[email.key]}`}>
            <Mail size={20} aria-hidden="true" /> Email
          </a>
        )}
        {phone && (
          <a className="btn btn--soft" href={`tel:${String(client.values[phone.key]).replace(/[^\d+]/g, '')}`}>
            <Phone size={20} aria-hidden="true" /> Llamar
          </a>
        )}
        {canEdit && (
          <>
            <button className="btn btn--primary" onClick={onEdit}>
              <Pencil size={20} aria-hidden="true" /> Editar
            </button>
            {client.active ? (
              <button className="btn btn--danger-ghost" onClick={onDeactivate}>
                <UserX size={20} aria-hidden="true" /> Desactivar
              </button>
            ) : (
              <button className="btn btn--soft" onClick={onReactivate}>
                <UserCheck size={20} aria-hidden="true" /> Reactivar
              </button>
            )}
          </>
        )}
      </div>

      <dl className="detail__fields">
        {titleFields.map((f) => (
          <div key={f.key} className="detail__row">
            <dt>{f.label}</dt>
            <dd>
              <FieldView field={f} value={client.values[f.key]} />
            </dd>
          </div>
        ))}
        {body.map((f) => (
          <div key={f.key} className={`detail__row ${f.type === 'texto_largo' ? 'detail__row--wide' : ''}`}>
            <dt>{f.label}</dt>
            <dd>
              <FieldView field={f} value={client.values[f.key]} />
            </dd>
          </div>
        ))}
      </dl>

      {children}

      {(client.createdAt || client.updatedAt) && (
        <p className="detail__meta">
          {client.createdAt && <>Alta: {formatDateTime(client.createdAt)}</>}
          {client.createdAt && client.updatedAt && ' · '}
          {client.updatedAt && <>Última modificación: {formatDateTime(client.updatedAt)}</>}
        </p>
      )}
    </article>
  )
}
