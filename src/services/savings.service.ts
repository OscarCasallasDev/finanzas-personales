import { numericFromCents } from '@/lib/money'
import { requireSupabase } from '@/lib/supabase'
import type { GoalStatus, SavingsGoalInsert } from '@/types/database'
import type { SavingsContribution, SavingsGoal } from '@/types/domain'
import { requireData, unwrap } from './base'
import { toSavingsContribution, toSavingsGoal } from './mappers'

export type SavingsGoalInput = {
  name: string
  description: string | null
  targetAmountCents: number
  targetDate: string | null
  accountId: string | null
  status: GoalStatus
}

export type SavingsContributionInput = {
  goalId: string
  amountCents: number
  date: string
  accountId: string | null
  note: string | null
}

export async function listSavingsGoals(): Promise<SavingsGoal[]> {
  const rows = await unwrap(
    requireSupabase().from('savings_goals').select('*').order('created_at', { ascending: true }),
  )
  return (rows ?? []).map(toSavingsGoal)
}

export async function listSavingsContributions(): Promise<SavingsContribution[]> {
  const rows = await unwrap(
    requireSupabase()
      .from('savings_contributions')
      .select('*')
      .order('date', { ascending: false })
      .order('created_at', { ascending: false }),
  )
  return (rows ?? []).map(toSavingsContribution)
}

export async function createSavingsGoal(input: SavingsGoalInput): Promise<SavingsGoal> {
  const row = await unwrap(
    requireSupabase()
      .from('savings_goals')
      .insert({
        name: input.name.trim(),
        description: input.description?.trim() || null,
        target_amount: numericFromCents(input.targetAmountCents),
        target_date: input.targetDate,
        account_id: input.accountId,
        status: input.status,
      })
      .select('*')
      .single(),
  )
  return toSavingsGoal(requireData(row, 'No se pudo crear la meta.'))
}

export async function updateSavingsGoal(
  id: string,
  input: Partial<SavingsGoalInput>,
): Promise<SavingsGoal> {
  const payload: Partial<SavingsGoalInsert> = {}
  if (input.name !== undefined) payload.name = input.name.trim()
  if (input.description !== undefined) payload.description = input.description?.trim() || null
  if (input.targetAmountCents !== undefined) {
    payload.target_amount = numericFromCents(input.targetAmountCents)
  }
  if (input.targetDate !== undefined) payload.target_date = input.targetDate
  if (input.accountId !== undefined) payload.account_id = input.accountId
  if (input.status !== undefined) payload.status = input.status

  const row = await unwrap(
    requireSupabase().from('savings_goals').update(payload).eq('id', id).select('*').single(),
  )
  return toSavingsGoal(requireData(row, 'No se pudo actualizar la meta.'))
}

export async function setSavingsGoalStatus(id: string, status: GoalStatus): Promise<SavingsGoal> {
  return updateSavingsGoal(id, { status })
}

export async function addSavingsContribution(
  input: SavingsContributionInput,
): Promise<string> {
  const data = await unwrap(
    requireSupabase().rpc('register_savings_contribution', {
      p_goal_id: input.goalId,
      p_amount: numericFromCents(input.amountCents),
      p_date: input.date,
      p_account_id: input.accountId,
      p_note: input.note?.trim() || null,
    }),
  )
  return requireData(data, 'No se pudo registrar el aporte.')
}

export async function deleteSavingsContribution(id: string): Promise<void> {
  await unwrap(requireSupabase().rpc('delete_savings_contribution', { p_contribution_id: id }))
}

export async function deleteSavingsGoal(id: string): Promise<void> {
  await unwrap(requireSupabase().rpc('delete_savings_goal', { p_goal_id: id }))
}
