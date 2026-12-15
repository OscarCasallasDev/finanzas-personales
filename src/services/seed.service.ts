import { requireSupabase } from '@/lib/supabase'
import { requireData, unwrap } from './base'

/** Carga los datos iniciales proporcionados para la identidad actual. */
export async function seedPhase2Data(): Promise<number> {
  const data = await unwrap(requireSupabase().rpc('seed_phase2_data'))
  return requireData(data, 'No se pudo cargar la información inicial.')
}

/** Configuración idempotente de Fase 4 (cuentas, gastos fijos, tarjeta y reservas). */
export async function bootstrapPhase4Data(): Promise<number> {
  const data = await unwrap(requireSupabase().rpc('bootstrap_phase4_data'))
  return data ?? 0
}

/** Crea el presupuesto de gasolina y las obligaciones mensuales sin duplicar. */
export async function ensurePhase4Month(year: number, month: number): Promise<number> {
  const data = await unwrap(
    requireSupabase().rpc('ensure_phase4_month', { p_year: year, p_month: month }),
  )
  return data ?? 0
}
