import { numericFromCents } from '@/lib/money'
import { requireSupabase } from '@/lib/supabase'
import type { DebtInsert, DebtPriority } from '@/types/database'
import type { Debt, DebtPayment } from '@/types/domain'
import { requireData, unwrap } from './base'
import { toDebt, toDebtPayment } from './mappers'

export type DebtInput = {
  name: string
  creditor: string | null
  initialAmountCents: number
  date: string
  dueDate: string | null
  installmentCount: number | null
  installmentAmountCents: number | null
  description: string | null
  priority: DebtPriority
}

export type DebtPaymentInput = {
  debtId: string
  amountCents: number
  date: string
  accountId: string
  note: string | null
}

export async function listDebts(): Promise<Debt[]> {
  const rows = await unwrap(
    requireSupabase().from('debts').select('*').order('date', { ascending: false }),
  )
  return (rows ?? []).map(toDebt)
}

export async function listDebtPayments(): Promise<DebtPayment[]> {
  const rows = await unwrap(
    requireSupabase()
      .from('debt_payments')
      .select('*')
      .order('date', { ascending: false })
      .order('created_at', { ascending: false }),
  )
  return (rows ?? []).map(toDebtPayment)
}

export async function createDebt(input: DebtInput): Promise<Debt> {
  const row = await unwrap(
    requireSupabase()
      .from('debts')
      .insert({
        name: input.name.trim(),
        creditor: input.creditor?.trim() || null,
        initial_amount: numericFromCents(input.initialAmountCents),
        date: input.date,
        due_date: input.dueDate,
        installment_count: input.installmentCount,
        installment_amount:
          input.installmentAmountCents === null
            ? null
            : numericFromCents(input.installmentAmountCents),
        description: input.description?.trim() || null,
        priority: input.priority,
      })
      .select('*')
      .single(),
  )
  return toDebt(requireData(row, 'No se pudo registrar la deuda.'))
}

export async function updateDebt(id: string, input: Partial<DebtInput>): Promise<Debt> {
  const payload: Partial<DebtInsert> = {}
  if (input.name !== undefined) payload.name = input.name.trim()
  if (input.creditor !== undefined) payload.creditor = input.creditor?.trim() || null
  if (input.initialAmountCents !== undefined) {
    payload.initial_amount = numericFromCents(input.initialAmountCents)
  }
  if (input.date !== undefined) payload.date = input.date
  if (input.dueDate !== undefined) payload.due_date = input.dueDate
  if (input.installmentCount !== undefined) payload.installment_count = input.installmentCount
  if (input.installmentAmountCents !== undefined) {
    payload.installment_amount =
      input.installmentAmountCents === null
        ? null
        : numericFromCents(input.installmentAmountCents)
  }
  if (input.description !== undefined) payload.description = input.description?.trim() || null
  if (input.priority !== undefined) payload.priority = input.priority

  const row = await unwrap(
    requireSupabase().from('debts').update(payload).eq('id', id).select('*').single(),
  )
  return toDebt(requireData(row, 'No se pudo actualizar la deuda.'))
}

export async function deleteDebt(id: string): Promise<void> {
  await unwrap(requireSupabase().rpc('delete_debt', { p_debt_id: id }))
}

export async function addDebtPayment(input: DebtPaymentInput): Promise<string> {
  const data = await unwrap(
    requireSupabase().rpc('register_debt_payment', {
      p_debt_id: input.debtId,
      p_amount: numericFromCents(input.amountCents),
      p_date: input.date,
      p_account_id: input.accountId,
      p_note: input.note?.trim() || null,
    }),
  )
  return requireData(data, 'No se pudo registrar el pago.')
}

export async function deleteDebtPayment(id: string): Promise<void> {
  await unwrap(requireSupabase().rpc('delete_debt_payment', { p_payment_id: id }))
}
