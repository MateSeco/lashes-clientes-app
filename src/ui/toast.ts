import { useEffect, useState } from 'react'

export type ToastKind = 'info' | 'success' | 'error'
export interface Toast {
  id: number
  kind: ToastKind
  text: string
}

let seq = 0
let toasts: Toast[] = []
const listeners = new Set<(t: Toast[]) => void>()
const emit = () => listeners.forEach((l) => l(toasts))

/** Muestra un aviso breve en la parte inferior de la pantalla. */
export function toast(text: string, kind: ToastKind = 'info', ms = 3800) {
  const t = { id: ++seq, kind, text }
  toasts = [...toasts, t].slice(-3)
  emit()
  setTimeout(() => {
    toasts = toasts.filter((x) => x.id !== t.id)
    emit()
  }, ms)
}

export function useToasts(): Toast[] {
  const [list, setList] = useState(toasts)
  useEffect(() => {
    listeners.add(setList)
    return () => {
      listeners.delete(setList)
    }
  }, [])
  return list
}
