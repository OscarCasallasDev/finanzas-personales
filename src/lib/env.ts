const url = (import.meta.env.VITE_SUPABASE_URL ?? '').trim()
const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim()
const authEmailDomain =
  (import.meta.env.VITE_AUTH_EMAIL_DOMAIN ?? '').trim().toLowerCase() || 'finanzas.local'

export const supabaseConfig = {
  url,
  anonKey,
  authEmailDomain,
  isConfigured: url.length > 0 && anonKey.length > 0,
} as const

export const APP_NAME = 'Finanzas Personales'
