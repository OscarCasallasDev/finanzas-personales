import { currentUserId, requireSupabase } from '@/lib/supabase'
import { numericFromCents } from '@/lib/money'
import type { PayPeriod } from '@/types/database'
import type { PayPeriodPlan } from '@/types/domain'
import { requireData, unwrap } from './base'
import { toPayPeriodPlan } from './mappers'

export type PayPeriodPlanInput = {
  periodMonth: string
  period: PayPeriod
  expectedIncomeOverrideCents: number | null
  plannedSavingsCents: number
  notes: string | null
}

export async function listPayPeriodPlans(): Promise<PayPeriodPlan[]> {
  const rows = await unwrap(
    requireSupabase()
      .from('pay_period_plans')
      .select('*')
      .order('period_month', { ascending: false }),
  )
  return (rows ?? []).map(toPayPeriodPlan)
}

export async function upsertPayPeriodPlan(
  input: PayPeriodPlanInput,
): Promise<PayPeriodPlan> {
  const userId = await currentUserId()
  const row = await unwrap(
    requireSupabase()
      .from('pay_period_plans')
      .upsert(
        {
          user_id: userId,
          period_month: input.periodMonth,
          period: input.period,
          expected_income_override:
            input.expectedIncomeOverrideCents === null
              ? null
              : numericFromCents(input.expectedIncomeOverrideCents),
          planned_savings: numericFromCents(input.plannedSavingsCents),
          notes: input.notes?.trim() || null,
        },
        { onConflict: 'user_id,period_month,period' },
      )
      .select('*')
      .single(),
  )
  return toPayPeriodPlan(requireData(row, 'No se pudo guardar el plan de la quincena.'))
}
