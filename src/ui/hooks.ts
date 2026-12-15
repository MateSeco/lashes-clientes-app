import { useEffect, useState } from 'react'

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const m = window.matchMedia(query)
    const on = () => setMatches(m.matches)
    m.addEventListener('change', on)
    on()
    return () => m.removeEventListener('change', on)
  }, [query])
  return matches
}

export function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

/** Vista dividida (lista + ficha) en tablets horizontales o pantallas anchas. */
export const SPLIT_QUERY = '(min-width: 1000px), (min-width: 880px) and (orientation: landscape)'

const base = import.meta.env.BASE_URL
export const brandImg = (name: string) => `${base}brand/${name}.png`
