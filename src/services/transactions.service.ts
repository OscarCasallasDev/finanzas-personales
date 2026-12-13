import { numericFromCents } from '@/lib/money'
import { requireSupabase } from '@/lib/supabase'
import type { ExpenseKind, TransactionInsert, TransactionStatus } from '@/types/database'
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
}

export type TransferInput = {
  fromAccountId: string
  toAccountId: string
  amountCents: number
  date: string
  name?: string
  description?: string
}

function toPayload(input: TransactionInput): TransactionInsert {
  return {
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
    requireSupabase().from('transactions').insert(toPayload(input)).select('*').single(),
  )
  return toTransaction(requireData(row, 'No se pudo guardar el movimiento.'))
}

export async function updateTransaction(
  id: string,
  input: TransactionInput,
): Promise<Transaction> {
  const row = await unwrap(
    requireSupabase().from('transactions').update(toPayload(input)).eq('id', id).select('*').single(),
  )
  return toTransaction(requireData(row, 'No se pudo actualizar el movimiento.'))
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
