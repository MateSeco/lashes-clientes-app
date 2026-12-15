import { X } from 'lucide-react'
import type { Client, FieldDef, FilterValue, Filters } from '../../types'
import { emptyFilterFor, optionsFor } from '../../search/filter'

interface Props {
  fields: FieldDef[]
  clients: Client[]
  filters: Filters
  resultCount: number
  entityPlural: string
  onChange: (f: Filters) => void
  onClose: () => void
}

/** Panel lateral con un control de filtro por cada campo `filtrable`, según su tipo. */
export function FilterPanel({ fields, clients, filters, resultCount, entityPlural, onChange, onClose }: Props) {
  const filterable = fields.filter((f) => f.filterable)
  const set = (key: string, fv: FilterValue) => onChange({ ...filters, [key]: fv })

  return (
    <div className="overlay" onClick={onClose}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-label="Filtros" onClick={(e) => e.stopPropagation()}>
        <header className="drawer__head">
          <h2>Filtros</h2>
          <button className="icon-btn" aria-label="Cerrar filtros" onClick={onClose}>
            <X size={22} />
          </button>
        </header>

        <div className="drawer__body">
          {filterable.length === 0 && (
            <p className="muted">
              Todavía no hay campos filtrables. En la pestaña <b>_campos</b> de la hoja, poné <b>sí</b> en la columna{' '}
              <b>filtrable</b> de los campos que quieras usar como filtro.
            </p>
          )}
          {filterable.map((f) => {
            const fv = filters[f.key] ?? emptyFilterFor(f)
            return (
              <section key={f.key} className="filter">
                <h3 className="filter__label">{f.label}</h3>
                {fv.kind === 'contains' && (
                  <input
                    className="input"
                    placeholder="Contiene…"
                    value={fv.text}
                    onChange={(e) => set(f.key, { kind: 'contains', text: e.target.value })}
                  />
                )}
                {fv.kind === 'options' && (
                  <div className="chips">
                    {optionsFor(f, clients).map((o) => {
                      const on = fv.values.includes(o)
                      return (
                        <button
                          key={o}
                          aria-pressed={on}
                          className={`chip ${on ? 'is-on' : ''}`}
                          onClick={() =>
                            set(f.key, { kind: 'options', values: on ? fv.values.filter((x) => x !== o) : [...fv.values, o] })
                          }
                        >
                          {o}
                        </button>
                      )
                    })}
                  </div>
                )}
                {fv.kind === 'range' && (
                  <div className="range">
                    <label>
                      <span>Desde</span>
                      <input
                        className="input"
                        type={f.type === 'fecha' ? 'date' : 'number'}
                        inputMode={f.type === 'numero' ? 'decimal' : undefined}
                        value={fv.min}
                        onChange={(e) => set(f.key, { ...fv, min: e.target.value })}
                      />
                    </label>
                    <label>
                      <span>Hasta</span>
                      <input
                        className="input"
                        type={f.type === 'fecha' ? 'date' : 'number'}
                        inputMode={f.type === 'numero' ? 'decimal' : undefined}
                        value={fv.max}
                        onChange={(e) => set(f.key, { ...fv, max: e.target.value })}
                      />
                    </label>
                  </div>
                )}
                {fv.kind === 'bool' && (
                  <div className="segmented">
                    {([null, true, false] as const).map((b) => (
                      <button
                        key={String(b)}
                        aria-pressed={fv.value === b}
                        className={`segmented__btn ${fv.value === b ? 'is-on' : ''}`}
                        onClick={() => set(f.key, { kind: 'bool', value: b })}
                      >
                        {b === null ? 'Todas' : b ? 'Sí' : 'No'}
                      </button>
                    ))}
                  </div>
                )}
              </section>
            )
          })}
        </div>

        <footer className="drawer__foot">
          <button className="btn btn--ghost" onClick={() => onChange({})}>
            Limpiar
          </button>
          <button className="btn btn--primary" onClick={onClose}>
            Ver {resultCount} {entityPlural}
          </button>
        </footer>
      </aside>
    </div>
  )
}
