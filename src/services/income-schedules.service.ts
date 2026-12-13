import { numericFromCents } from '@/lib/money'
import { requireSupabase } from '@/lib/supabase'
import type { IncomeDayRule, IncomeScheduleInsert } from '@/types/database'
import type { IncomeSchedule } from '@/types/domain'
import { requireData, unwrap } from './base'
import { toIncomeSchedule } from './mappers'

export type IncomeScheduleInput = {
  name: string
  amountCents: number
  dayRule: IncomeDayRule
  categoryId: string
  accountId: string
  isActive: boolean
  startDate: string
  endDate: string | null
}

function toPayload(input: IncomeScheduleInput): IncomeScheduleInsert {
  return {
    name: input.name.trim(),
    amount: numericFromCents(input.amountCents),
    day_rule: input.dayRule,
    category_id: input.categoryId,
    account_id: input.accountId,
    is_active: input.isActive,
    start_date: input.startDate,
    end_date: input.endDate,
  }
}

export async function listIncomeSchedules(): Promise<IncomeSchedule[]> {
  const rows = await unwrap(
    requireSupabase()
      .from('income_schedules')
      .select('*')
      .order('day_rule', { ascending: true })
      .order('name', { ascending: true }),
  )
  return (rows ?? []).map(toIncomeSchedule)
}

export async function createIncomeSchedule(
  input: IncomeScheduleInput,
): Promise<IncomeSchedule> {
  const row = await unwrap(
    requireSupabase().from('income_schedules').insert(toPayload(input)).select('*').single(),
  )
  return toIncomeSchedule(requireData(row, 'No se pudo crear el ingreso planificado.'))
}

export async function updateIncomeSchedule(
  id: string,
  input: Partial<IncomeScheduleInput>,
): Promise<IncomeSchedule> {
  const payload: Partial<IncomeScheduleInsert> = {}
  if (input.name !== undefined) payload.name = input.name.trim()
  if (input.amountCents !== undefined) payload.amount = numericFromCents(input.amountCents)
  if (input.dayRule !== undefined) payload.day_rule = input.dayRule
  if (input.categoryId !== undefined) payload.category_id = input.categoryId
  if (input.accountId !== undefined) payload.account_id = input.accountId
  if (input.isActive !== undefined) payload.is_active = input.isActive
  if (input.startDate !== undefined) payload.start_date = input.startDate
  if (input.endDate !== undefined) payload.end_date = input.endDate

  const row = await unwrap(
    requireSupabase().from('income_schedules').update(payload).eq('id', id).select('*').single(),
  )
  return toIncomeSchedule(requireData(row, 'No se pudo actualizar el ingreso planificado.'))
}

export async function deleteIncomeSchedule(id: string): Promise<void> {
  await unwrap(requireSupabase().from('income_schedules').delete().eq('id', id))
}
