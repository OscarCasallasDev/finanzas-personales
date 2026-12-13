const url = (import.meta.env.VITE_SUPABASE_URL ?? '').trim()
const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim()

export const supabaseConfig = {
  url,
  anonKey,
  isConfigured: url.length > 0 && anonKey.length > 0,
} as const

export const APP_NAME = 'Finanzas Personales'
