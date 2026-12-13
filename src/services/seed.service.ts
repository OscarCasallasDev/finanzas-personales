import { requireSupabase } from '@/lib/supabase'
import { requireData, unwrap } from './base'

/** Carga los datos iniciales proporcionados para la identidad actual. */
export async function seedPhase2Data(): Promise<number> {
  const data = await unwrap(requireSupabase().rpc('seed_phase2_data'))
  return requireData(data, 'No se pudo cargar la información inicial.')
}
