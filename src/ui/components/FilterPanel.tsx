import { X } from 'lucide-react'
import type { Client, FieldDef, FilterValue, Filters } from '../../types'
import { emptyFilterFor, optionsFor } from '../../search/filter'
import type { ServiceFilter, StatusFilter } from '../../search/serviceFilter'
import { SERVICE_LIST } from '../../data/entities'
import { pluralize } from '../../format'

interface Props {
  fields: FieldDef[]
  clients: Client[]
  filters: Filters
  serviceFilter: ServiceFilter
  /** Cuántas fichas hay con cada estado, para mostrarlo en los botones. */
  statusCounts: Record<StatusFilter, number>
  resultCount: number
  entitySingular: string
  entityPlural: string
  onChange: (f: Filters) => void
  onServiceFilterChange: (f: ServiceFilter) => void
  onClear: () => void
  onClose: () => void
}

const STATUS_LABELS: Record<StatusFilter, string> = { active: 'Activas', inactive: 'Inactivas', all: 'Todas' }

/**
 * Panel lateral de filtros. Arriba van los que no salen de `_campos` porque dependen de los servicios y del estado de la
 * ficha (estado, servicios realizados, último servicio); después, un control por cada campo `filtrable`, según su tipo.
 */
export function FilterPanel({
  fields,
  clients,
  filters,
  serviceFilter: sf,
  statusCounts,
  resultCount,
  entitySingular,
  entityPlural,
  onChange,
  onServiceFilterChange,
  onClear,
  onClose,
}: Props) {
  const filterable = fields.filter((f) => f.filterable)
  const set = (key: string, fv: FilterValue) => onChange({ ...filters, [key]: fv })
  const setSf = (patch: Partial<ServiceFilter>) => onServiceFilterChange({ ...sf, ...patch })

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
          <section className="filter">
            <h3 className="filter__label">Estado</h3>
            <div className="segmented">
              {(['active', 'inactive', 'all'] as const).map((s) => (
                <button
                  key={s}
                  aria-pressed={sf.status === s}
                  className={`segmented__btn ${sf.status === s ? 'is-on' : ''}`}
                  onClick={() => setSf({ status: s })}
                >
                  {STATUS_LABELS[s]} ({statusCounts[s]})
                </button>
              ))}
            </div>
          </section>

          <section className="filter">
            <h3 className="filter__label">Servicios realizados</h3>
            <div className="chips">
              {SERVICE_LIST.map((t) => {
                const on = sf.types.includes(t.key)
                return (
                  <button
                    key={t.key}
                    aria-pressed={on}
                    className={`chip ${on ? 'is-on' : ''}`}
                    onClick={() => setSf({ types: on ? sf.types.filter((k) => k !== t.key) : [...sf.types, t.key] })}
                  >
                    {t.label}
                  </button>
                )
              })}
            </div>
            <p className="muted">Aparecen las {entityPlural} que se hicieron alguno de los servicios elegidos.</p>
          </section>

          <section className="filter">
            <h3 className="filter__label">Último servicio</h3>
            <div className="range">
              <label>
                <span>Desde</span>
                <input className="input" type="date" value={sf.from} onChange={(e) => setSf({ from: e.target.value })} />
              </label>
              <label>
                <span>Hasta</span>
                <input className="input" type="date" value={sf.to} onChange={(e) => setSf({ to: e.target.value })} />
              </label>
            </div>
            <p className="muted">
              {sf.types.length
                ? 'Se mira la fecha del último servicio entre los tipos elegidos.'
                : 'Se mira la fecha del servicio más reciente, de cualquier tipo.'}{' '}
              Las {entityPlural} sin servicios no aparecen cuando se usa este filtro.
            </p>
          </section>

          {filterable.length === 0 && (
            <p className="muted">
              Los campos de la ficha también pueden usarse como filtro: quien administra la app los activa en la pestaña{' '}
              <b>_campos</b> de la hoja (columna <b>filtrable</b>).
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
          <button className="btn btn--ghost" onClick={onClear}>
            Limpiar
          </button>
          <button className="btn btn--primary" onClick={onClose}>
            Ver {pluralize(resultCount, entitySingular, entityPlural)}
          </button>
        </footer>
      </aside>
    </div>
  )
}
