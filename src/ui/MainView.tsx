import { useEffect, useMemo, useState } from 'react'
import { ArrowDownAZ, ArrowUpZA, Plus } from 'lucide-react'
import type { Client, ClientValues, Filters, Service, ServiceKey, SortState } from '../types'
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
import { RecordForm } from './components/RecordForm'
import { ClientServices } from './components/ClientServices'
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
  /** Baja y alta lógicas de la clienta (nunca se borra la fila). */
  onSetActive: (id: string, active: boolean) => Promise<boolean>
  onCreateService: (type: ServiceKey, clientId: string, v: ClientValues) => Promise<Service | null>
  onUpdateService: (type: ServiceKey, id: string, v: ClientValues) => Promise<Service | null>
  onRemoveService: (type: ServiceKey, id: string) => Promise<boolean>
  onRefresh: () => void
  onSync?: () => void
  onSignOut?: () => void
}

const B = config.brand
const SORTABLE = new Set(['texto', 'email', 'telefono', 'numero', 'fecha', 'seleccion', 'booleano'])

export function MainView(p: MainViewProps) {
  const { fields, clients, role, services, serviceSchemas } = p.data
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
  const [toDeactivate, setToDeactivate] = useState<Client | null>(null)
  const [deactivating, setDeactivating] = useState(false)
  const [showInactive, setShowInactive] = useState(false)

  // Las inactivas no se borran: solo se ocultan de la lista, salvo que se pida verlas.
  const inactiveCount = useMemo(() => clients.filter((c) => !c.active).length, [clients])
  const pool = useMemo(() => (showInactive ? clients : clients.filter((c) => c.active)), [clients, showInactive])

  // Si el esquema cambia y el campo de orden ya no existe, volver al de por defecto.
  useEffect(() => {
    if (!fields.some((f) => f.key === sort.key)) setSort({ key: defaultSortKey, dir: 'asc' })
  }, [fields, sort.key, defaultSortKey])

  const index = useMemo(() => buildSearchIndex(pool, fields), [pool, fields])
  const visible = useMemo(() => {
    const found = applySearchAndFilters(pool, fields, query, filters, index)
    return sortClients(found, sort, title.map((f) => f.key).reverse())
  }, [pool, fields, query, filters, index, sort, title])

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

  async function confirmDeactivate() {
    if (!toDeactivate) return
    setDeactivating(true)
    const ok = await p.onSetActive(toDeactivate.id, false)
    setDeactivating(false)
    if (ok) setToDeactivate(null) // la ficha queda abierta, ahora marcada como inactiva
  }

  async function reactivate(c: Client) {
    if (await p.ensureWrite()) await p.onSetActive(c.id, true)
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
      onDeactivate={async () => (await p.ensureWrite()) && setToDeactivate(selected)}
      onReactivate={() => reactivate(selected)}
    >
      <ClientServices
        key={selected.id}
        clientId={selected.id}
        services={services.filter((s) => s.clientId === selected.id)}
        allServices={services}
        schemas={serviceSchemas}
        canEdit={isAdmin}
        ensureWrite={p.ensureWrite}
        onCreate={p.onCreateService}
        onUpdate={p.onUpdateService}
        onRemove={p.onRemoveService}
      />
    </ClientDetail>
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
                {visible.length === pool.length ? `${pool.length} ${B.entityPlural}` : `${visible.length} de ${pool.length}`}
                {inactiveCount > 0 && (
                  <button className="link-btn" aria-pressed={showInactive} onClick={() => setShowInactive((v) => !v)}>
                    {showInactive ? 'Ocultar inactivas' : `Ver inactivas (${inactiveCount})`}
                  </button>
                )}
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
          ) : pool.length ? (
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
          ) : clients.length ? (
            <div className="empty">
              <img src={brandImg('ojo')} alt="" width={88} height={88} className="empty__img" />
              <p>No hay {B.entityPlural} activas.</p>
              <button className="btn btn--soft" onClick={() => setShowInactive(true)}>
                Ver inactivas ({inactiveCount})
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
          clients={pool}
          filters={filters}
          resultCount={visible.length}
          entityPlural={B.entityPlural}
          onChange={setFilters}
          onClose={() => setFiltersOpen(false)}
        />
      )}

      {form && (
        <RecordForm
          title={form.client ? `Editar ${B.entitySingular}` : `Nueva ${B.entitySingular}`}
          fields={fields}
          records={clients}
          initial={form.client}
          duplicateNoun={B.entitySingular}
          onCancel={() => setForm(null)}
          onSave={save}
        />
      )}

      {toDeactivate && (
        <ConfirmDialog
          title={`¿Desactivar a ${displayName(toDeactivate, title)}?`}
          confirmLabel="Desactivar"
          busy={deactivating}
          onConfirm={confirmDeactivate}
          onCancel={() => setToDeactivate(null)}
        >
          La ficha no se borra: deja de aparecer en la lista y conserva todos sus servicios. Se puede volver a verla con
          «Ver inactivas» y reactivarla cuando haga falta.
        </ConfirmDialog>
      )}
    </div>
  )
}
