import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'
import { supabaseConfig } from '@/lib/env'
import { AppError } from '@/lib/utils'
import type { Database } from '@/types/database'

export type AppSupabaseClient = SupabaseClient<Database>

export const supabase: AppSupabaseClient | null = supabaseConfig.isConfigured
  ? createClient<Database>(supabaseConfig.url, supabaseConfig.anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        storageKey: 'finanzas-personales-auth',
      },
    })
  : null

export function requireSupabase(): AppSupabaseClient {
  if (!supabase) {
    throw new AppError(
      'Supabase no está configurado. Define VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY.',
    )
  }
  return supabase
}

let sessionPromise: Promise<Session> | null = null

async function createAnonymousSession(): Promise<Session> {
  const client = requireSupabase()

  const { data: existing, error: readError } = await client.auth.getSession()
  if (readError) {
    throw new AppError('No se pudo leer la sesión guardada en este navegador.', {
      cause: readError,
    })
  }
  if (existing.session) return existing.session

  const { data, error } = await client.auth.signInAnonymously()
  if (error) {
    throw new AppError(
      error.message.includes('Anonymous sign-ins are disabled')
        ? 'La autenticación anónima está desactivada en Supabase. Actívala en Authentication → Providers → Anonymous y vuelve a cargar.'
        : 'No se pudo crear la sesión anónima. Revisa la configuración de Supabase.',
      { cause: error },
    )
  }
  if (!data.session) {
    throw new AppError('Supabase no devolvió una sesión anónima válida.')
  }
  return data.session
}

/**
 * Garantiza una sesión anónima persistida en el navegador. Se memoiza para evitar
 * crear dos identidades si la app monta varias consultas a la vez.
 */
export function ensureSession(): Promise<Session> {
  if (!sessionPromise) {
    sessionPromise = createAnonymousSession().catch((error: unknown) => {
      sessionPromise = null
      throw error
    })
  }
  return sessionPromise
}

export async function currentUserId(): Promise<string> {
  const session = await ensureSession()
  return session.user.id
}

