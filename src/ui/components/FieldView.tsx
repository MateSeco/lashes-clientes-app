import type { FieldDef, FieldValue } from '../../types'
import { isEmpty } from '../../data/rows'
import { formatDate, formatNumber } from '../../format'

/** Muestra un valor según el tipo de campo (solo lectura). */
export function FieldView({ field, value }: { field: FieldDef; value: FieldValue }) {
  if (isEmpty(value)) return <span className="muted">—</span>
  switch (field.type) {
    case 'email':
      return (
        <a className="link" href={`mailto:${value}`}>
          {String(value)}
        </a>
      )
    case 'telefono':
      return (
        <a className="link" href={`tel:${String(value).replace(/[^\d+]/g, '')}`}>
          {String(value)}
        </a>
      )
    case 'fecha':
      return <span>{formatDate(String(value))}</span>
    case 'numero':
      return <span>{typeof value === 'number' ? formatNumber(value) : String(value)}</span>
    case 'booleano':
      return <span className={`pill ${value ? 'pill--yes' : 'pill--no'}`}>{value ? 'Sí' : 'No'}</span>
    case 'seleccion':
      return <span className="chip chip--static">{String(value)}</span>
    case 'multiseleccion':
      return (
        <span className="chips">
          {(value as string[]).map((v) => (
            <span key={v} className="chip chip--static">
              {v}
            </span>
          ))}
        </span>
      )
    case 'texto_largo':
      return <p className="pre">{String(value)}</p>
    default:
      return <span>{String(value)}</span>
  }
}
