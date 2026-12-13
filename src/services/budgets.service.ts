import { currentUserId, requireSupabase } from '@/lib/supabase'
import { numericFromCents } from '@/lib/money'
import { AppError } from '@/lib/utils'
import type { BudgetSettings } from '@/types/domain'
import type { Budget } from '@/types/domain'
import { requireData, unwrap } from './base'
import { toBudget, toBudgetSettings } from './mappers'

export type BudgetInput = {
  year: number
  month: number
  categoryId: string
  amountCents: number
}

export type BudgetSettingsInput = {
  needsPct: number
  wantsPct: number
  savingsPct: number
}

export async function listBudgetsByYear(year: number): Promise<Budget[]> {
  const rows = await unwrap(
    requireSupabase()
      .from('budgets')
      .select('*')
      .eq('year', year)
      .order('month', { ascending: true }),
  )
  return (rows ?? []).map(toBudget)
}

export async function listAllBudgets(): Promise<Budget[]> {
  const rows = await unwrap(
    requireSupabase().from('budgets').select('*').order('year', { ascending: false }),
  )
  return (rows ?? []).map(toBudget)
}

export async function upsertBudget(input: BudgetInput): Promise<Budget> {
  const userId = await currentUserId()
  const row = await unwrap(
    requireSupabase()
      .from('budgets')
      .upsert(
        {
          user_id: userId,
          year: input.year,
          month: input.month,
          category_id: input.categoryId,
          amount: numericFromCents(input.amountCents),
        },
        { onConflict: 'user_id,year,month,category_id' },
      )
      .select('*')
      .single(),
  )
  return toBudget(requireData(row, 'No se pudo guardar el presupuesto.'))
}

export async function deleteBudget(id: string): Promise<void> {
  await unwrap(requireSupabase().from('budgets').delete().eq('id', id))
}

export async function getBudgetSettings(): Promise<BudgetSettings> {
  const row = await unwrap(requireSupabase().from('budget_settings').select('*').maybeSingle())
  return row ? toBudgetSettings(row) : { needsPct: 50, wantsPct: 30, savingsPct: 20 }
}

export async function updateBudgetSettings(input: BudgetSettingsInput): Promise<BudgetSettings> {
  const total = input.needsPct + input.wantsPct + input.savingsPct
  if (Math.abs(total - 100) > 0.001) {
    throw new AppError('Los porcentajes deben sumar exactamente 100%.')
  }

  const userId = await currentUserId()
  const row = await unwrap(
    requireSupabase()
      .from('budget_settings')
      .upsert(
        {
          user_id: userId,
          needs_pct: input.needsPct,
          wants_pct: input.wantsPct,
          savings_pct: input.savingsPct,
        },
        { onConflict: 'user_id' },
      )
      .select('*')
      .single(),
  )
  return toBudgetSettings(requireData(row, 'No se pudieron guardar los porcentajes.'))
}
