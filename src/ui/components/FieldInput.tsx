import type { FieldDef, FieldValue } from '../../types'

interface Props {
  field: FieldDef
  value: FieldValue
  options: string[]
  error?: string
  onChange: (v: FieldValue) => void
}

/** Control de edición según el tipo de campo. Los números se editan como texto y se convierten al guardar. */
export function FieldInput({ field, value, options, error, onChange }: Props) {
  const id = `f-${field.key}`
  const label = (
    <label className="field__label" htmlFor={id}>
      {field.label}
      {field.required && <span className="field__req"> *</span>}
    </label>
  )
  const wide = field.wide || field.type === 'texto_largo' || field.type === 'multiseleccion'
  const str = value === null || value === undefined ? '' : String(value)

  let control
  switch (field.type) {
    case 'texto_largo':
      control = <textarea id={id} className="input" rows={4} value={str} onChange={(e) => onChange(e.target.value)} />
      break
    case 'booleano':
      control = (
        <div className="segmented" role="radiogroup" aria-labelledby={id}>
          {[true, false].map((b) => (
            <button
              key={String(b)}
              type="button"
              role="radio"
              aria-checked={value === b}
              className={`segmented__btn ${value === b ? 'is-on' : ''}`}
              onClick={() => onChange(value === b ? null : b)}
            >
              {b ? 'Sí' : 'No'}
            </button>
          ))}
        </div>
      )
      break
    case 'seleccion':
      if (options.length > 0 && options.length <= 8) {
        control = (
          <div className="chips" role="radiogroup">
            {options.map((o) => (
              <button
                key={o}
                type="button"
                role="radio"
                aria-checked={value === o}
                className={`chip ${value === o ? 'is-on' : ''}`}
                onClick={() => onChange(value === o ? '' : o)}
              >
                {o}
              </button>
            ))}
          </div>
        )
      } else if (field.options.length > 0) {
        control = (
          <select id={id} className="input" value={str} onChange={(e) => onChange(e.target.value)}>
            <option value="">—</option>
            {options.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        )
      } else {
        control = (
          <>
            <input id={id} className="input" list={`${id}-list`} value={str} onChange={(e) => onChange(e.target.value)} />
            <datalist id={`${id}-list`}>
              {options.map((o) => (
                <option key={o} value={o} />
              ))}
            </datalist>
          </>
        )
      }
      break
    case 'multiseleccion': {
      const list = Array.isArray(value) ? value : []
      const all = [...new Set([...options, ...list])]
      control = all.length ? (
        <div className="chips">
          {all.map((o) => {
            const on = list.includes(o)
            return (
              <button
                key={o}
                type="button"
                aria-pressed={on}
                className={`chip ${on ? 'is-on' : ''}`}
                onClick={() => onChange(on ? list.filter((x) => x !== o) : [...list, o])}
              >
                {o}
              </button>
            )
          })}
        </div>
      ) : (
        <input
          id={id}
          className="input"
          placeholder="Separar con comas"
          value={list.join(', ')}
          onChange={(e) => onChange(e.target.value.split(',').map((s) => s.trim()).filter(Boolean))}
        />
      )
      break
    }
    default: {
      const type = { email: 'email', telefono: 'tel', fecha: 'date', numero: 'text' }[field.type as string] ?? 'text'
      const inputMode =
        field.type === 'numero' ? (field.integer ? 'numeric' : 'decimal') : field.type === 'telefono' ? 'tel' : undefined
      control = (
        <input
          id={id}
          className="input"
          type={type}
          inputMode={inputMode}
          autoComplete="off"
          autoCapitalize={field.type === 'texto' ? 'words' : 'off'}
          value={str}
          onChange={(e) => onChange(e.target.value)}
        />
      )
    }
  }

  return (
    <div className={`field ${wide ? 'field--wide' : ''} ${error ? 'has-error' : ''}`}>
      {label}
      {control}
      {error && <div className="field__error">{error}</div>}
    </div>
  )
}
