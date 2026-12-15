import { X } from 'lucide-react'
import type { FieldDef, Filters } from '../../types'
import { describeFilter, isFilterActive } from '../../search/filter'
import { formatDate } from '../../format'

export function ActiveFilters({ fields, filters, onChange }: { fields: FieldDef[]; filters: Filters; onChange: (f: Filters) => void }) {
  const active = fields.filter((f) => isFilterActive(filters[f.key]))
  if (!active.length) return null
  return (
    <div className="active-filters">
      {active.map((f) => (
        <button
          key={f.key}
          className="chip chip--removable"
          aria-label={`Quitar filtro ${f.label}`}
          onClick={() => {
            const next = { ...filters }
            delete next[f.key]
            onChange(next)
          }}
        >
          {describeFilter(f, filters[f.key], formatDate)}
          <X size={16} aria-hidden="true" />
        </button>
      ))}
      {active.length > 1 && (
        <button className="link-btn" onClick={() => onChange({})}>
          Quitar todos
        </button>
      )}
    </div>
  )
}
