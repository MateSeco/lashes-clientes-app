import { useEffect, useMemo, useState } from 'react'
import { ArrowDownAZ, ArrowUpZA, Plus } from 'lucide-react'
import type { Client, ClientValues, Filters, SortState } from '../types'
import type { LoadResult } from '../data/repo'
import { titleFields as getTitleFields } from '../data/schema'
import { applySearchAndFilters, buildSearchIndex, isFilterActive, sortClients } from '../search/filter'
import { config } from '../config'
import { displayName } from '../format'
import { brandImg, SPLIT_QUERY, useDebounced, useMediaQuery } from './hooks'
import { TopBar } from './components/TopBar'
import { SearchBar } from './components/SearchBar'
import { ActiveFilters } from './components/ActiveFilters'
import { FilterPanel } from './components/FilterPanel'
import { ClientList } from './components/ClientList'
import { ClientDetail } from './components/ClientDetail'
import { ClientForm } from './components/ClientForm'
import { ConfirmDialog } from './components/ConfirmDialog'

export interface MainViewProps {
  data: LoadResult
  email: string
  refreshing: boolean
  sheetUrl?: string
  banner?: React.ReactNode
  /** Antes de abrir el formulario: asegura el permiso de escritura (puede abrir el login de Google). */
  ensureWrite: () => Promise<boolean>
  onCreate: (v: ClientValues) => Promise<Client | null>
  onUpdate: (id: string, v: ClientValues) => Promise<Client | null>
  onRemove: (id: string) => Promise<boolean>
  onRefresh: () => void
  onSync?: () => void
  onSignOut?: () => void
}

const B = config.brand
const SORTABLE = new Set(['texto', 'email', 'telefono', 'numero', 'fecha', 'seleccion', 'booleano'])

export function MainView(p: MainViewProps) {
  const { fields, clients, role } = p.data
  const isAdmin = role === 'admin'
  const split = useMediaQuery(SPLIT_QUERY)

  const title = useMemo(() => getTitleFields(fields), [fields])
  const titleKeys = useMemo(() => new Set(title.map((f) => f.key)), [title])
  const extra = useMemo(() => fields.filter((f) => f.inList && !titleKeys.has(f.key)), [fields, titleKeys])
  const sortable = useMemo(() => fields.filter((f) => SORTABLE.has(f.type)), [fields])
  // Orden por defecto: apellido si existe, si no el primer campo del nombre.
  const defaultSortKey = fields.find((f) => f.key === 'apellido')?.key ?? title[0]?.key ?? fields[0]?.key ?? ''

  const [rawQuery, setRawQuery] = useState('')
  const query = useDebounced(rawQuery, 150)
  const [filters, setFilters] = useState<Filters>({})
  const [sort, setSort] = useState<SortState>({ key: defaultSortKey, dir: 'asc' })
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [form, setForm] = useState<{ client: Client | null } | null>(null)
  const [toDelete, setToDelete] = useState<Client | null>(null)
  const [deleting, setDeleting] = useState(false)

  // Si el esquema cambia y el campo de orden ya no existe, volver al de por defecto.
  useEffect(() => {
    if (!fields.some((f) => f.key === sort.key)) setSort({ key: defaultSortKey, dir: 'asc' })
  }, [fields, sort.key, defaultSortKey])

  const index = useMemo(() => buildSearchIndex(clients, fields), [clients, fields])
  const visible = useMemo(() => {
    const found = applySearchAndFilters(clients, fields, query, filters, index)
    return sortClients(found, sort, title.map((f) => f.key).reverse())
  }, [clients, fields, query, filters, index, sort, title])

  const sortField = fields.find((f) => f.key === sort.key)
  const groupKey = sortField && sortField.type === 'texto' && sort.dir === 'asc' ? sort.key : null
  const activeCount = fields.filter((f) => isFilterActive(filters[f.key])).length
  const selected = clients.find((c) => c.id === selectedId) ?? null

  // En vista dividida, mostrar la primera ficha si no hay ninguna elegida.
  useEffect(() => {
    if (split && !selected && visible.length) setSelectedId(visible[0].id)
  }, [split, selected, visible])

  async function openForm(client: Client | null) {
    if (await p.ensureWrite()) setForm({ client })
  }

  async function save(values: ClientValues): Promise<boolean> {
    const saved = form?.client ? await p.onUpdate(form.client.id, values) : await p.onCreate(values)
    if (saved) {
      setForm(null)
      setSelectedId(saved.id)
      // Si la ficha nueva quedaría oculta por la búsqueda o filtros, limpiarlos.
      if (!form?.client) {
        setRawQuery('')
        setFilters({})
      }
    }
    return !!saved
  }

  async function confirmDelete() {
    if (!toDelete) return
    setDeleting(true)
    const ok = await p.onRemove(toDelete.id)
    setDeleting(false)
    if (ok) {
      setToDelete(null)
      setSelectedId(null)
    }
  }

  const detail = selected ? (
    <ClientDetail
      client={selected}
      fields={fields}
      titleFields={title}
      canEdit={isAdmin}
      showBack={!split}
      onBack={() => setSelectedId(null)}
      onEdit={() => openForm(selected)}
      onDelete={async () => (await p.ensureWrite()) && setToDelete(selected)}
    />
  ) : (
    <div className="empty">
      <img src={brandImg('corazon')} alt="" width={96} height={96} className="empty__img" />
      <p>Elegí una {B.entitySingular} de la lista para ver su ficha.</p>
    </div>
  )

  return (
    <div className="app">
      <TopBar
        brandName={B.name}
        subtitle={`Registro de ${B.entityPlural}`}
        role={role}
        email={p.email}
        refreshing={p.refreshing}
        sheetUrl={p.sheetUrl}
        onRefresh={p.onRefresh}
        onSync={p.onSync}
        onSignOut={p.onSignOut}
      />
      {p.banner}

      <main className={`main ${split ? 'main--split' : ''}`}>
        <section className="pane pane--list" aria-label={`Lista de ${B.entityPlural}`}>
          <div className="pane__top">
            <SearchBar
              query={rawQuery}
              onQuery={setRawQuery}
              activeFilters={activeCount}
              onOpenFilters={() => setFiltersOpen(true)}
              placeholder={`Buscar ${B.entityPlural}…`}
            />
            <ActiveFilters fields={fields} filters={filters} onChange={setFilters} />
            <div className="list-tools">
              <span className="list-tools__count">
                {visible.length === clients.length
                  ? `${clients.length} ${B.entityPlural}`
                  : `${visible.length} de ${clients.length}`}
              </span>
              <label className="sort">
                <span>Ordenar por</span>
                <select value={sort.key} onChange={(e) => setSort({ key: e.target.value, dir: 'asc' })}>
                  {sortable.map((f) => (
                    <option key={f.key} value={f.key}>
                      {f.label}
                    </option>
                  ))}
                </select>
                <button
                  className="icon-btn icon-btn--sm"
                  aria-label={sort.dir === 'asc' ? 'Orden ascendente' : 'Orden descendente'}
                  onClick={() => setSort((s) => ({ ...s, dir: s.dir === 'asc' ? 'desc' : 'asc' }))}
                >
                  {sort.dir === 'asc' ? <ArrowDownAZ size={20} /> : <ArrowUpZA size={20} />}
                </button>
              </label>
            </div>
          </div>

          {visible.length ? (
            <ClientList
              clients={visible}
              titleFields={title}
              extraFields={extra}
              groupKey={groupKey}
              selectedId={selectedId}
              onSelect={setSelectedId}
            />
          ) : clients.length ? (
            <div className="empty">
              <img src={brandImg('ojo')} alt="" width={88} height={88} className="empty__img" />
              <p>No encontramos {B.entityPlural} con esa búsqueda.</p>
              <button
                className="btn btn--soft"
                onClick={() => {
                  setRawQuery('')
                  setFilters({})
                }}
              >
                Limpiar búsqueda y filtros
              </button>
            </div>
          ) : (
            <div className="empty">
              <img src={brandImg('trenza')} alt="" width={88} height={88} className="empty__img" />
              <p>Todavía no hay {B.entityPlural} cargadas.</p>
              {isAdmin && (
                <button className="btn btn--primary" onClick={() => openForm(null)}>
                  <Plus size={20} /> Agregar la primera
                </button>
              )}
            </div>
          )}
        </section>

        {split ? (
          <section className="pane pane--detail">{detail}</section>
        ) : (
          <section className={`slide-panel ${selected ? 'is-open' : ''}`} aria-hidden={!selected}>
            {selected && detail}
          </section>
        )}
      </main>

      {isAdmin && (!selected || split) && (
        <button className="fab" onClick={() => openForm(null)}>
          <Plus size={26} aria-hidden="true" />
          <span>Nueva {B.entitySingular}</span>
        </button>
      )}

      {filtersOpen && (
        <FilterPanel
          fields={fields}
          clients={clients}
          filters={filters}
          resultCount={visible.length}
          entityPlural={B.entityPlural}
          onChange={setFilters}
          onClose={() => setFiltersOpen(false)}
        />
      )}

      {form && (
        <ClientForm
          fields={fields}
          clients={clients}
          initial={form.client}
          entitySingular={B.entitySingular}
          onCancel={() => setForm(null)}
          onSave={save}
        />
      )}

      {toDelete && (
        <ConfirmDialog
          title={`¿Eliminar a ${displayName(toDelete, title)}?`}
          confirmLabel="Eliminar"
          danger
          busy={deleting}
          onConfirm={confirmDelete}
          onCancel={() => setToDelete(null)}
        >
          Se borra la fila de la hoja. Si fue un error, se puede recuperar desde el historial de versiones de Google Sheets.
        </ConfirmDialog>
      )}
    </div>
  )
}
