import { requireSupabase } from '@/lib/supabase'
import type { ProfileRow } from '@/types/database'
import { requireData, unwrap } from './base'

export type Profile = {
  id: string
  phase2SeededAt: string | null
}

export async function getProfile(): Promise<Profile> {
  const row = await unwrap<ProfileRow>(
    requireSupabase().from('profiles').select('*').maybeSingle(),
  )
  const profile = requireData<ProfileRow>(row, 'No se encontró el perfil de la identidad actual.')
  return {
    id: profile.id,
    phase2SeededAt: profile.phase2_seeded_at,
  }
}
