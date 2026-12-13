import { numericFromCents } from '@/lib/money'
import { requireSupabase } from '@/lib/supabase'
import type { AccountInsert, AccountType } from '@/types/database'
import type { Account } from '@/types/domain'
import { requireData, unwrap } from './base'
import { toAccount } from './mappers'

export type AccountInput = {
  name: string
  type: AccountType
  initialBalanceCents: number
  initialBalanceDate: string
}

export async function listAccounts(): Promise<Account[]> {
  const rows = await unwrap(
    requireSupabase().from('accounts').select('*').order('created_at', { ascending: true }),
  )
  return (rows ?? []).map(toAccount)
}

export async function createAccount(input: AccountInput): Promise<Account> {
  const row = await unwrap(
    requireSupabase()
      .from('accounts')
      .insert({
        name: input.name.trim(),
        type: input.type,
        initial_balance: numericFromCents(input.initialBalanceCents),
        initial_balance_date: input.initialBalanceDate,
      })
      .select('*')
      .single(),
  )
  return toAccount(requireData(row, 'No se pudo crear la cuenta.'))
}

export async function updateAccount(
  id: string,
  input: Partial<AccountInput> & { isActive?: boolean },
): Promise<Account> {
  const payload: Partial<AccountInsert> = {}
  if (input.name !== undefined) payload.name = input.name.trim()
  if (input.type !== undefined) payload.type = input.type
  if (input.initialBalanceCents !== undefined) {
    payload.initial_balance = numericFromCents(input.initialBalanceCents)
  }
  if (input.initialBalanceDate !== undefined) {
    payload.initial_balance_date = input.initialBalanceDate
  }
  if (input.isActive !== undefined) payload.is_active = input.isActive

  const row = await unwrap(
    requireSupabase().from('accounts').update(payload).eq('id', id).select('*').single(),
  )
  return toAccount(requireData(row, 'No se pudo actualizar la cuenta.'))
}

export async function setAccountActive(id: string, isActive: boolean): Promise<Account> {
  return updateAccount(id, { isActive })
}
