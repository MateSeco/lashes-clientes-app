import { useMemo, useState } from 'react'
import { Pencil, Plus, Trash2, X } from 'lucide-react'
import type { ClientValues, FieldDef, Service, ServiceKey } from '../../types'
import { SERVICE_LIST, SERVICE_TYPES } from '../../data/entities'
import { formatDate, todayIso } from '../../format'
import { FieldView } from './FieldView'
import { RecordForm } from './RecordForm'
import { ConfirmDialog } from './ConfirmDialog'

interface Props {
  clientId: string
  /** Servicios de esta clienta. */
  services: Service[]
  /** Todos los servicios: sirven para sugerir opciones en los formularios. */
  allServices: Service[]
  schemas: Record<ServiceKey, FieldDef[]>
  canEdit: boolean
  /** Antes de abrir un formulario: asegura el permiso de escritura (puede abrir el login de Google). */
  ensureWrite: () => Promise<boolean>
  onCreate: (type: ServiceKey, clientId: string, values: ClientValues) => Promise<Service | null>
  onUpdate: (type: ServiceKey, id: string, values: ClientValues) => Promise<Service | null>
  onRemove: (type: ServiceKey, id: string) => Promise<boolean>
}

const keyOf = (s: Pick<Service, 'type' | 'id'>) => `${s.type}:${s.id}`

function result(s: Service): string {
  const v = s.values.resultado
  return typeof v === 'number' ? `${v}/10` : ''
}

/** Servicios realizados a una clienta: lista (más reciente primero), alta, detalle, edición y baja. */
export function ClientServices({
  clientId,
  services,
  allServices,
  schemas,
  canEdit,
  ensureWrite,
  onCreate,
  onUpdate,
  onRemove,
}: Props) {
  const [picking, setPicking] = useState(false)
  const [form, setForm] = useState<{ type: ServiceKey; initial: Service | null } | null>(null)
  const [viewKey, setViewKey] = useState<string | null>(null)
  const [toDelete, setToDelete] = useState<Service | null>(null)
  const [deleting, setDeleting] = useState(false)

  const sorted = useMemo(
    () =>
      [...services].sort((a, b) => {
        const byDate = String(b.values.fecha ?? '').localeCompare(String(a.values.fecha ?? ''))
        return byDate || b.id.localeCompare(a.id)
      }),
    [services],
  )
  // Se busca en la lista viva, así el detalle se actualiza solo después de editar.
  const viewing = viewKey ? (services.find((s) => keyOf(s) === viewKey) ?? null) : null

  async function save(values: ClientValues): Promise<boolean> {
    if (!form) return false
    const saved = form.initial
      ? await onUpdate(form.type, form.initial.id, values)
      : await onCreate(form.type, clientId, values)
    if (saved) setForm(null)
    return !!saved
  }

  async function confirmDelete() {
    if (!toDelete) return
    setDeleting(true)
    const ok = await onRemove(toDelete.type, toDelete.id)
    setDeleting(false)
    if (ok) setToDelete(null)
  }

  return (
    <section className="services" aria-label="Servicios">
      <header className="services__head">
        <h3>
          Servicios <span className="muted">({services.length})</span>
        </h3>
        {canEdit && (
          <button className="btn btn--primary btn--sm" onClick={async () => (await ensureWrite()) && setPicking(true)}>
            <Plus size={18} aria-hidden="true" /> Nuevo servicio
          </button>
        )}
      </header>

      {sorted.length ? (
        <ul className="service-list">
          {sorted.map((s) => (
            <li key={keyOf(s)}>
              <button className="service-row" onClick={() => setViewKey(keyOf(s))}>
                <span className="chip chip--static chip--sm">{SERVICE_TYPES[s.type].label}</span>
                <span className="service-row__date">{formatDate(String(s.values.fecha ?? '')) || 'Sin fecha'}</span>
                <span className="service-row__id">{s.id}</span>
                <span className="service-row__result">{result(s)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted services__empty">Todavía no hay servicios registrados.</p>
      )}

      {picking && (
        <div className="overlay overlay--center" onClick={() => setPicking(false)}>
          <div className="dialog" role="dialog" aria-modal="true" aria-label="Elegir servicio" onClick={(e) => e.stopPropagation()}>
            <h2 className="dialog__title">¿Qué servicio se hizo?</h2>
            <div className="chips dialog__body">
              {SERVICE_LIST.map((t) => (
                <button
                  key={t.key}
                  className="chip"
                  onClick={() => {
                    setPicking(false)
                    setForm({ type: t.key, initial: null })
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="dialog__actions">
              <button className="btn btn--ghost" onClick={() => setPicking(false)}>
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {form && (
        <RecordForm
          title={`${form.initial ? 'Editar' : 'Nuevo'} servicio · ${SERVICE_TYPES[form.type].label}`}
          fields={schemas[form.type]}
          records={allServices.filter((s) => s.type === form.type)}
          initial={form.initial}
          defaults={{ fecha: todayIso() }}
          onCancel={() => setForm(null)}
          onSave={save}
        />
      )}

      {viewing && (
        <div className="overlay overlay--center" onClick={() => setViewKey(null)}>
          <div
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-label={`${SERVICE_TYPES[viewing.type].label} ${viewing.id}`}
            onClick={(e) => e.stopPropagation()}
          >
            <header className="sheet__head">
              <h2>
                {SERVICE_TYPES[viewing.type].label} <span className="muted">{viewing.id}</span>
              </h2>
              <button type="button" className="icon-btn" aria-label="Cerrar" onClick={() => setViewKey(null)}>
                <X size={22} />
              </button>
            </header>
            <div className="sheet__body">
              <dl className="detail__fields">
                {schemas[viewing.type].map((f) => (
                  <div key={f.key} className={`detail__row ${f.type === 'texto_largo' ? 'detail__row--wide' : ''}`}>
                    <dt>{f.label}</dt>
                    <dd>
                      <FieldView field={f} value={viewing.values[f.key] ?? null} />
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
            {canEdit && (
              <footer className="sheet__foot">
                <button
                  className="btn btn--danger-ghost"
                  onClick={async () => {
                    if (!(await ensureWrite())) return
                    setViewKey(null)
                    setToDelete(viewing)
                  }}
                >
                  <Trash2 size={20} aria-hidden="true" /> Eliminar
                </button>
                <button
                  className="btn btn--primary"
                  onClick={async () => {
                    if (!(await ensureWrite())) return
                    setViewKey(null)
                    setForm({ type: viewing.type, initial: viewing })
                  }}
                >
                  <Pencil size={20} aria-hidden="true" /> Editar
                </button>
              </footer>
            )}
          </div>
        </div>
      )}

      {toDelete && (
        <ConfirmDialog
          title={`¿Eliminar el servicio ${toDelete.id}?`}
          confirmLabel="Eliminar"
          danger
          busy={deleting}
          onConfirm={confirmDelete}
          onCancel={() => setToDelete(null)}
        >
          Se borra la fila de la pestaña {SERVICE_TYPES[toDelete.type].tab}. Si fue un error, se puede recuperar desde el
          historial de versiones de Google Sheets.
        </ConfirmDialog>
      )}
    </section>
  )
}
