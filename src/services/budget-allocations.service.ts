import { numericFromCents } from '@/lib/money'
import { currentUserId, requireSupabase } from '@/lib/supabase'
import type { PayPeriod } from '@/types/database'
import type { BudgetAllocation } from '@/types/domain'
import { requireData, unwrap } from './base'
import { toBudgetAllocation } from './mappers'

export async function listBudgetAllocations(): Promise<BudgetAllocation[]> {
  const rows = await unwrap(requireSupabase().from('budget_allocations').select('*'))
  return (rows ?? []).map(toBudgetAllocation)
}

export async function upsertBudgetAllocation(input: {
  budgetId: string
  period: PayPeriod
  amountCents: number
}): Promise<BudgetAllocation> {
  const userId = await currentUserId()
  const row = await unwrap(
    requireSupabase()
      .from('budget_allocations')
      .upsert(
        {
          user_id: userId,
          budget_id: input.budgetId,
          period: input.period,
          amount: numericFromCents(input.amountCents),
        },
        { onConflict: 'budget_id,period' },
      )
      .select('*')
      .single(),
  )
  return toBudgetAllocation(requireData(row, 'No se pudo guardar la asignación.'))
}

export async function deleteBudgetAllocation(id: string): Promise<void> {
  await unwrap(requireSupabase().from('budget_allocations').delete().eq('id', id))
}
