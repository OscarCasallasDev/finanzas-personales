import { numericFromCents } from '@/lib/money'
import { makeISODate } from '@/lib/dates'
import { requireSupabase } from '@/lib/supabase'
import { resolvePayPeriod } from '@/domain/pay-periods'
import type {
  ExpenseKind,
  PayPeriod,
  TransactionInsert,
  TransactionStatus,
} from '@/types/database'
import type { Transaction } from '@/types/domain'
import { requireData, unwrap } from './base'
import { toTransaction } from './mappers'

export type TransactionInput = {
  type: 'income' | 'expense'
  status: TransactionStatus
  name: string
  amountCents: number
  date: string
  accountId: string
  categoryId: string
  expenseKind: ExpenseKind | null
  description: string | null
  payPeriod?: PayPeriod | null
  periodMonth?: string | null
  dueDate?: string | null
  expectedAmountCents?: number | null
  paidDate?: string | null
}

export type TransferInput = {
  fromAccountId: string
  toAccountId: string
  amountCents: number
  date: string
  name?: string
  description?: string
}

function toPayload(input: TransactionInput, mode: 'create' | 'update'): TransactionInsert {
  const period = resolvePayPeriod(input.date, {
    kind: input.type,
    period: input.payPeriod ?? null,
    periodMonth: input.periodMonth ?? null,
  })
  const payload: TransactionInsert = {
    type: input.type,
    status: input.status,
    name: input.name.trim(),
    amount: numericFromCents(input.amountCents),
    date: input.date,
    account_id: input.accountId,
    transfer_account_id: null,
    category_id: input.categoryId,
    expense_kind: input.type === 'expense' ? (input.expenseKind ?? 'variable') : null,
    description: input.description?.trim() || null,
  }

  if (mode === 'create' || input.payPeriod !== undefined) {
    payload.pay_period = period.period
    payload.period_month = makeISODate(period.year, period.month, 1)
  }
  if (input.dueDate !== undefined) payload.due_date = input.dueDate
  if (input.expectedAmountCents !== undefined) {
    payload.expected_amount =
      input.expectedAmountCents === null ? null : numericFromCents(input.expectedAmountCents)
  }
  if (input.paidDate !== undefined) payload.paid_date = input.paidDate
  if (mode === 'create' && input.paidDate === undefined) {
    payload.paid_date = input.status === 'settled' ? input.date : null
  }

  return payload
}

export async function listTransactions(): Promise<Transaction[]> {
  const rows = await unwrap(
    requireSupabase()
      .from('transactions')
      .select('*')
      .order('date', { ascending: false })
      .order('created_at', { ascending: false }),
  )
  return (rows ?? []).map(toTransaction)
}

export async function createTransaction(input: TransactionInput): Promise<Transaction> {
  const row = await unwrap(
    requireSupabase()
      .from('transactions')
      .insert(toPayload(input, 'create'))
      .select('*')
      .single(),
  )
  return toTransaction(requireData(row, 'No se pudo guardar el movimiento.'))
}

export async function updateTransaction(
  id: string,
  input: TransactionInput,
): Promise<Transaction> {
  const row = await unwrap(
    requireSupabase()
      .from('transactions')
      .update(toPayload(input, 'update'))
      .eq('id', id)
      .select('*')
      .single(),
  )
  return toTransaction(requireData(row, 'No se pudo actualizar el movimiento.'))
}

export async function settleObligation(input: {
  transaction: Transaction
  paidDate: string
  amountCents: number
  accountId: string
}): Promise<Transaction> {
  const { transaction } = input
  const row = await unwrap(
    requireSupabase()
      .from('transactions')
      .update({
        status: 'settled',
        date: input.paidDate,
        paid_date: input.paidDate,
        amount: numericFromCents(input.amountCents),
        account_id: input.accountId,
        expected_amount: numericFromCents(
          transaction.expectedAmountCents ?? transaction.amountCents,
        ),
        due_date: transaction.dueDate ?? transaction.date,
      })
      .eq('id', transaction.id)
      .select('*')
      .single(),
  )
  return toTransaction(requireData(row, 'No se pudo registrar el pago.'))
}

export async function reopenObligation(transaction: Transaction): Promise<Transaction> {
  const row = await unwrap(
    requireSupabase()
      .from('transactions')
      .update({
        status: 'pending',
        paid_date: null,
        date: transaction.dueDate ?? transaction.date,
        amount: numericFromCents(transaction.expectedAmountCents ?? transaction.amountCents),
      })
      .eq('id', transaction.id)
      .select('*')
      .single(),
  )
  return toTransaction(requireData(row, 'No se pudo reabrir la obligación.'))
}

export async function moveTransactionPeriod(
  id: string,
  payPeriod: PayPeriod,
  periodMonth: string,
): Promise<Transaction> {
  const row = await unwrap(
    requireSupabase()
      .from('transactions')
      .update({ pay_period: payPeriod, period_month: periodMonth })
      .eq('id', id)
      .select('*')
      .single(),
  )
  return toTransaction(requireData(row, 'No se pudo mover la obligación de quincena.'))
}

export async function deleteTransaction(id: string): Promise<void> {
  await unwrap(requireSupabase().from('transactions').delete().eq('id', id))
}

export async function createTransfer(input: TransferInput): Promise<string> {
  const data = await unwrap(
    requireSupabase().rpc('create_transfer', {
      p_from_account: input.fromAccountId,
      p_to_account: input.toAccountId,
      p_amount: numericFromCents(input.amountCents),
      p_date: input.date,
      p_name: input.name?.trim() || null,
      p_description: input.description?.trim() || null,
    }),
  )
  return requireData(data, 'No se pudo registrar la transferencia.')
}

export type LoanIncomeInput = {
  amountCents: number
  date: string
  name: string
  accountId: string
  origin: string
}

/** Registra un préstamo recibido como entrada de dinero y crea la deuda asociada. */
export async function registerLoanIncome(input: LoanIncomeInput): Promise<string> {
  const data = await unwrap(
    requireSupabase().rpc('register_loan_income', {
      p_amount: numericFromCents(input.amountCents),
      p_date: input.date,
      p_name: input.name.trim() || null,
      p_account_id: input.accountId,
      p_origin: input.origin.trim(),
    }),
  )
  return requireData(data, 'No se pudo registrar el préstamo.')
}
