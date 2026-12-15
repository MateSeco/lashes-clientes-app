import { X } from 'lucide-react'
import type { FieldDef, Filters } from '../../types'
import { describeFilter, isFilterActive } from '../../search/filter'
import {
  activeServiceFilterParts,
  clearServiceFilterPart,
  describeServiceFilterPart,
  type ServiceFilter,
} from '../../search/serviceFilter'
import { formatDate } from '../../format'

interface Props {
  fields: FieldDef[]
  filters: Filters
  serviceFilter: ServiceFilter
  onChange: (f: Filters) => void
  onServiceFilterChange: (f: ServiceFilter) => void
  onClear: () => void
}

/** Un botón por cada filtro activo, para quitarlo con un toque. */
export function ActiveFilters({ fields, filters, serviceFilter, onChange, onServiceFilterChange, onClear }: Props) {
  const active = fields.filter((f) => isFilterActive(filters[f.key]))
  const parts = activeServiceFilterParts(serviceFilter)
  if (!active.length && !parts.length) return null
  return (
    <div className="active-filters">
      {parts.map((part) => {
        const label = describeServiceFilterPart(serviceFilter, part, formatDate)
        return (
          <button
            key={part}
            className="chip chip--removable"
            aria-label={`Quitar filtro: ${label}`}
            onClick={() => onServiceFilterChange(clearServiceFilterPart(serviceFilter, part))}
          >
            {label}
            <X size={16} aria-hidden="true" />
          </button>
        )
      })}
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
      {active.length + parts.length > 1 && (
        <button className="link-btn" onClick={onClear}>
          Quitar todos
        </button>
      )}
    </div>
  )
}
