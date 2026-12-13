import { numericFromCents } from '@/lib/money'
import { requireSupabase } from '@/lib/supabase'
import type { PayPeriod, RecurrenceFrequency, RecurringExpenseInsert } from '@/types/database'
import type { RecurringExpense, RecurringExpensePriceChange } from '@/types/domain'
import { requireData, unwrap } from './base'
import { toRecurringExpense, toRecurringExpensePriceChange } from './mappers'

export type RecurringExpenseInput = {
  name: string
  expectedAmountCents: number
  categoryId: string
  accountId: string
  frequency: RecurrenceFrequency
  dueDay: number
  startDate: string
  endDate: string | null
  description: string | null
  payPeriod: PayPeriod
}

function toPayload(input: RecurringExpenseInput): RecurringExpenseInsert {
  return {
    name: input.name.trim(),
    expected_amount: numericFromCents(input.expectedAmountCents),
    category_id: input.categoryId,
    account_id: input.accountId,
    frequency: input.frequency,
    due_day: input.dueDay,
    start_date: input.startDate,
    end_date: input.endDate,
    description: input.description?.trim() || null,
    pay_period: input.payPeriod,
  }
}

export async function listRecurringExpenses(): Promise<RecurringExpense[]> {
  const rows = await unwrap(
    requireSupabase()
      .from('recurring_expenses')
      .select('*')
      .order('is_active', { ascending: false })
      .order('name', { ascending: true }),
  )
  return (rows ?? []).map(toRecurringExpense)
}

export async function createRecurringExpense(
  input: RecurringExpenseInput,
): Promise<RecurringExpense> {
  const row = await unwrap(
    requireSupabase().from('recurring_expenses').insert(toPayload(input)).select('*').single(),
  )
  return toRecurringExpense(requireData(row, 'No se pudo crear el gasto fijo.'))
}

export async function updateRecurringExpense(
  id: string,
  input: Partial<RecurringExpenseInput> & { isActive?: boolean },
): Promise<RecurringExpense> {
  const payload: Partial<RecurringExpenseInsert> = {}
  if (input.name !== undefined) payload.name = input.name.trim()
  if (input.expectedAmountCents !== undefined) {
    payload.expected_amount = numericFromCents(input.expectedAmountCents)
  }
  if (input.categoryId !== undefined) payload.category_id = input.categoryId
  if (input.accountId !== undefined) payload.account_id = input.accountId
  if (input.frequency !== undefined) payload.frequency = input.frequency
  if (input.dueDay !== undefined) payload.due_day = input.dueDay
  if (input.startDate !== undefined) payload.start_date = input.startDate
  if (input.endDate !== undefined) payload.end_date = input.endDate
  if (input.description !== undefined) payload.description = input.description?.trim() || null
  if (input.payPeriod !== undefined) payload.pay_period = input.payPeriod
  if (input.isActive !== undefined) payload.is_active = input.isActive

  const row = await unwrap(
    requireSupabase().from('recurring_expenses').update(payload).eq('id', id).select('*').single(),
  )
  return toRecurringExpense(requireData(row, 'No se pudo actualizar el gasto fijo.'))
}

export async function deleteRecurringExpense(id: string): Promise<void> {
  await unwrap(requireSupabase().from('recurring_expenses').delete().eq('id', id))
}

/** Genera las obligaciones del mes. Idempotente: devuelve cuántas se crearon. */
export async function generateRecurringExpenses(year: number, month: number): Promise<number> {
  const data = await unwrap(
    requireSupabase().rpc('generate_recurring_expenses', { p_year: year, p_month: month }),
  )
  return data ?? 0
}

export async function listRecurringPriceHistory(): Promise<RecurringExpensePriceChange[]> {
  const rows = await unwrap(
    requireSupabase()
      .from('recurring_expense_price_history')
      .select('*')
      .order('changed_at', { ascending: false }),
  )
  return (rows ?? []).map(toRecurringExpensePriceChange)
}
