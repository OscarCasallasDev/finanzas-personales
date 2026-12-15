import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'
import { supabaseConfig } from '@/lib/env'
import { AppError } from '@/lib/utils'
import type { Database } from '@/types/database'

export type AppSupabaseClient = SupabaseClient<Database>

/** Único propietario de la aplicación. El correo interno nunca se muestra en la UI. */
export const OWNER_USERNAME = 'Oscar Casallas'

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

export function normalizeUsername(username: string): string {
  return username
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
}

/** Correspondencia interna y determinista entre el nombre de usuario y el correo de Auth. */
export function usernameToEmail(username: string): string {
  const local = normalizeUsername(username)
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '')
  if (!local) {
    throw new AppError('Usuario o contraseña incorrectos.')
  }
  return `${local}@${supabaseConfig.authEmailDomain}`
}

function invalidCredentials(): AppError {
  return new AppError('Usuario o contraseña incorrectos.')
}

async function readSession(client: AppSupabaseClient): Promise<Session | null> {
  const { data, error } = await client.auth.getSession()
  if (error) {
    throw new AppError('No se pudo recuperar la sesión en este dispositivo.', { cause: error })
  }
  return data.session ?? null
}

export async function getCurrentSession(): Promise<Session | null> {
  const client = requireSupabase()
  const session = await readSession(client)
  if (!session) return null
  // Una sesión anónima antigua no da acceso hasta convertirse en la cuenta permanente.
  return session.user.is_anonymous ? null : session
}

/**
 * Inicia sesión con el usuario propietario. Si este dispositivo conserva la sesión
 * anónima antigua con los movimientos, la convierte en cuenta permanente conservando
 * el mismo UUID (método oficial de Supabase Auth).
 */
export async function signInWithUsername(username: string, password: string): Promise<Session> {
  const client = requireSupabase()
  const cleanUsername = normalizeUsername(username)
  if (!cleanUsername || password.length < 6) throw invalidCredentials()
  if (cleanUsername !== normalizeUsername(OWNER_USERNAME)) throw invalidCredentials()

  const email = usernameToEmail(username)
  const current = await readSession(client)

  if (current?.user.is_anonymous) {
    const { data, error } = await client.auth.updateUser({ email, password })
    if (!error && data.user) {
      const upgraded = await readSession(client)
      if (upgraded && !upgraded.user.is_anonymous) return upgraded
    }
    // Si la cuenta permanente ya existe (creada en otro dispositivo), continúa con login normal.
  }

  const { data, error } = await client.auth.signInWithPassword({ email, password })
  if (error || !data.session || data.session.user.is_anonymous) {
    if (data.session) await client.auth.signOut()
    throw new AppError('Usuario o contraseña incorrectos.', { cause: error })
  }
  return data.session
}

export async function signOutUser(): Promise<void> {
  const client = requireSupabase()
  const { error } = await client.auth.signOut()
  if (error) {
    throw new AppError('No se pudo cerrar la sesión.', { cause: error })
  }
}

export async function changeOwnerPassword(
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const client = requireSupabase()
  const session = await getCurrentSession()
  const email = session?.user.email
  if (!session || !email) throw new AppError('Tu sesión expiró. Vuelve a ingresar.')
  if (newPassword.length < 6) {
    throw new AppError('La nueva contraseña debe tener al menos 6 caracteres.')
  }
  const verify = await client.auth.signInWithPassword({ email, password: currentPassword })
  if (verify.error || !verify.data.session) {
    throw new AppError('La contraseña actual no es correcta.')
  }
  const { error } = await client.auth.updateUser({ password: newPassword })
  if (error) {
    throw new AppError('No se pudo cambiar la contraseña. Intenta de nuevo.', { cause: error })
  }
}

export async function currentUserId(): Promise<string> {
  const session = await getCurrentSession()
  if (!session) throw new AppError('Debes iniciar sesión para continuar.')
  return session.user.id
}
