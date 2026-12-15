import { Search, SlidersHorizontal, X } from 'lucide-react'

interface Props {
  query: string
  onQuery: (q: string) => void
  activeFilters: number
  onOpenFilters: () => void
  placeholder: string
}

export function SearchBar({ query, onQuery, activeFilters, onOpenFilters, placeholder }: Props) {
  return (
    <div className="searchbar">
      <div className="searchbar__box">
        <Search size={20} aria-hidden="true" />
        <input
          type="search"
          inputMode="search"
          enterKeyHint="search"
          placeholder={placeholder}
          aria-label="Buscar"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
        />
        {query && (
          <button className="icon-btn icon-btn--sm" aria-label="Borrar búsqueda" onClick={() => onQuery('')}>
            <X size={18} />
          </button>
        )}
      </div>
      <button className={`btn btn--filter ${activeFilters ? 'is-active' : ''}`} onClick={onOpenFilters}>
        <SlidersHorizontal size={20} aria-hidden="true" />
        <span>Filtros</span>
        {activeFilters > 0 && <span className="badge">{activeFilters}</span>}
      </button>
    </div>
  )
}
