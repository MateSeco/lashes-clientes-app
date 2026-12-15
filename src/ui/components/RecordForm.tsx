import { useMemo, useState } from 'react'
import { X } from 'lucide-react'
import type { ClientValues, FieldDef, FieldValue, ValuesRecord } from '../../types'
import { emptyValue, parseNumber } from '../../data/rows'
import { findDuplicates, validate } from '../../data/validate'
import { optionsFor } from '../../search/filter'
import { FieldInput } from './FieldInput'

interface Props {
  title: string
  fields: FieldDef[]
  /** Registros del mismo tipo: sirven para sugerir opciones y para avisar emails repetidos. */
  records: ValuesRecord[]
  /** null = alta. */
  initial: ValuesRecord | null
  /** Valores con los que arranca un alta (por ejemplo, la fecha de hoy). */
  defaults?: ClientValues
  /** Cómo llamar al registro en el aviso de email repetido ("clienta"). Sin esto no se controlan repetidos. */
  duplicateNoun?: string
  onCancel: () => void
  onSave: (values: ClientValues) => Promise<boolean>
}

/** Convierte el borrador (números como texto) en valores normalizados. */
function toValues(draft: ClientValues, fields: FieldDef[]): ClientValues {
  const out: ClientValues = {}
  for (const f of fields) {
    let v: FieldValue = draft[f.key] ?? emptyValue(f.type)
    if (f.type === 'numero') v = typeof v === 'number' ? v : parseNumber(String(v ?? ''))
    else if (typeof v === 'string') v = v.trim()
    out[f.key] = v
  }
  return out
}

/** Formulario de alta/edición para cualquier lista de campos: la ficha de una clienta o un servicio. */
export function RecordForm({ title, fields, records, initial, defaults = {}, duplicateNoun, onCancel, onSave }: Props) {
  const [draft, setDraft] = useState<ClientValues>(() => {
    const d: ClientValues = {}
    for (const f of fields)
      d[f.key] = initial ? (initial.values[f.key] ?? emptyValue(f.type)) : (defaults[f.key] ?? emptyValue(f.type))
    return d
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [dupAck, setDupAck] = useState(false)
  const options = useMemo(() => Object.fromEntries(fields.map((f) => [f.key, optionsFor(f, records)])), [fields, records])

  const values = toValues(draft, fields)
  const dups = duplicateNoun ? findDuplicates(values, fields, records, initial?.id) : []

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const errs = validate(values, fields)
    // Un número mal escrito queda null: avisar en vez de borrarlo en silencio.
    for (const f of fields)
      if (f.type === 'numero' && values[f.key] === null && String(draft[f.key] ?? '').trim()) errs[f.key] = 'Ingresá un número.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    if (dups.length && !dupAck) {
      setDupAck(true)
      return
    }
    setSaving(true)
    const ok = await onSave(values)
    setSaving(false)
    if (!ok) setDupAck(false)
  }

  return (
    <div className="overlay overlay--center">
      <form className="sheet" role="dialog" aria-modal="true" aria-label={title} onSubmit={submit} noValidate>
        <header className="sheet__head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" aria-label="Cerrar" onClick={onCancel}>
            <X size={22} />
          </button>
        </header>
        <div className="sheet__body form-grid">
          {fields.map((f) => (
            <FieldInput
              key={f.key}
              field={f}
              value={draft[f.key]}
              options={options[f.key]}
              error={errors[f.key] ?? (dups.includes(f.key) ? `Ya hay otra ${duplicateNoun} con este email.` : undefined)}
              onChange={(v) => {
                setDraft((d) => ({ ...d, [f.key]: v }))
                if (errors[f.key]) setErrors(({ [f.key]: _, ...rest }) => rest)
                setDupAck(false)
              }}
            />
          ))}
        </div>
        <footer className="sheet__foot">
          {dups.length > 0 && dupAck && <span className="warn">Hay un email repetido. Tocá Guardar otra vez para confirmar.</span>}
          <button type="button" className="btn btn--ghost" onClick={onCancel} disabled={saving}>
            Cancelar
          </button>
          <button type="submit" className="btn btn--primary" disabled={saving}>
            {saving ? 'Guardando…' : 'Guardar'}
          </button>
        </footer>
      </form>
    </div>
  )
}
