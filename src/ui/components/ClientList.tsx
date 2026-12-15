import { useEffect, useRef } from 'react'
import type { Client, FieldDef } from '../../types'
import { groupByInitial, valueToText } from '../../search/filter'
import { isEmpty } from '../../data/rows'
import { displayName, formatDate } from '../../format'
import { Avatar } from './Avatar'

interface Props {
  clients: Client[]
  titleFields: FieldDef[]
  /** Campos `en_lista` que no forman parte del nombre. */
  extraFields: FieldDef[]
  groupKey: string | null
  /** Si viene, se muestra en cada fila la fecha del último servicio (ordenando o filtrando por ella). */
  lastService?: Map<string, string> | null
  /** La fecha es el último servicio entre los tipos elegidos en el filtro, no el último de todos. */
  lastServiceScoped?: boolean
  selectedId: string | null
  onSelect: (id: string) => void
}

const CHIP_TYPES = new Set(['seleccion', 'multiseleccion', 'booleano'])

function lineValue(f: FieldDef, c: Client): string {
  const v = c.values[f.key]
  if (isEmpty(v)) return ''
  if (f.type === 'fecha') return formatDate(String(v))
  return valueToText(v)
}

export function ClientList({ clients, titleFields, extraFields, groupKey, lastService, lastServiceScoped, selectedId, onSelect }: Props) {
  const listRef = useRef<HTMLDivElement>(null)
  const textFields = extraFields.filter((f) => !CHIP_TYPES.has(f.type))
  const chipFields = extraFields.filter((f) => CHIP_TYPES.has(f.type))

  // Mantener visible la ficha seleccionada (por ejemplo, después de crear una).
  useEffect(() => {
    if (!selectedId) return
    listRef.current?.querySelector(`[data-id="${CSS.escape(selectedId)}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [selectedId])

  const groups = groupKey ? groupByInitial(clients, groupKey) : [{ letter: '', items: clients }]

  return (
    <div className="client-list" ref={listRef}>
      {groups.map((g) => (
        <section key={g.letter || 'all'} aria-label={g.letter || undefined}>
          {g.letter && <h3 className="client-list__letter">{g.letter}</h3>}
          <ul>
            {g.items.map((c) => {
              const name = displayName(c, titleFields)
              const lastDate = lastService?.get(c.id)
              const last = !lastService
                ? ''
                : lastDate
                  ? `${lastServiceScoped ? 'Último de los elegidos' : 'Último servicio'}: ${formatDate(lastDate)}`
                  : lastServiceScoped
                    ? 'Sin servicios de esos tipos'
                    : 'Sin servicios'
              const sub = [...textFields.map((f) => lineValue(f, c)), last].filter(Boolean).join(' · ')
              return (
                <li key={c.id}>
                  <button
                    data-id={c.id}
                    className={`client-row ${c.id === selectedId ? 'is-selected' : ''} ${c.active ? '' : 'client-row--inactive'}`}
                    aria-current={c.id === selectedId ? 'true' : undefined}
                    onClick={() => onSelect(c.id)}
                  >
                    <Avatar name={name} />
                    <span className="client-row__text">
                      <span className="client-row__title">{name}</span>
                      {sub && <span className="client-row__sub">{sub}</span>}
                    </span>
                    <span className="client-row__chips">
                      {!c.active && <span className="chip chip--static chip--sm">Inactiva</span>}
                      {chipFields.map((f) => {
                        const v = c.values[f.key]
                        if (isEmpty(v)) return null
                        const text = f.type === 'booleano' ? `${f.label}: ${v ? 'Sí' : 'No'}` : valueToText(v)
                        return (
                          <span key={f.key} className="chip chip--static chip--sm">
                            {text}
                          </span>
                        )
                      })}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}
