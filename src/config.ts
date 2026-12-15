const env = import.meta.env

export const config = {
  /** ID de cliente OAuth de Google. */
  googleClientId: (env.VITE_GOOGLE_CLIENT_ID ?? '').trim(),
  /** ID de la Google Sheet (lo que va entre /d/ y /edit en la URL). */
  spreadsheetId: (env.VITE_SPREADSHEET_ID ?? '').trim(),
  /** popup | redirect | auto */
  authMode: ((env.VITE_AUTH_MODE ?? 'auto').trim() || 'auto') as 'popup' | 'redirect' | 'auto',

  /** Nombres de las pestañas de la hoja. */
  sheets: {
    clients: 'Clientes',
    fields: '_campos',
    users: '_usuarios',
  },

  /** Textos de la marca. Cambiar acá si se prefiere "cliente/clientes". */
  brand: {
    name: 'Lashes by Ine',
    entitySingular: 'clienta',
    entityPlural: 'clientas',
  },
} as const

/** Sin las dos credenciales la app no puede conectarse a la hoja. */
export const isConfigured = Boolean(config.googleClientId && config.spreadsheetId)
