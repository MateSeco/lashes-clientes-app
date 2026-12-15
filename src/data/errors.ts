export type ErrorCode =
  | 'auth' // sesión vencida o sin token
  | 'forbidden' // la cuenta no tiene permiso (lectura o escritura)
  | 'not_found' // la hoja no existe o el ID es incorrecto
  | 'conflict' // la ficha cambió o ya no existe
  | 'needs_sync' // falta configurar/sincronizar la hoja
  | 'network'
  | 'unknown'

export class AppError extends Error {
  constructor(
    public code: ErrorCode,
    message: string,
    public status?: number,
  ) {
    super(message)
    this.name = 'AppError'
  }
}

export function toAppError(e: unknown): AppError {
  if (e instanceof AppError) return e
  if (e instanceof TypeError) return new AppError('network', 'No hay conexión. Revisá internet y probá de nuevo.')
  return new AppError('unknown', e instanceof Error ? e.message : String(e))
}
