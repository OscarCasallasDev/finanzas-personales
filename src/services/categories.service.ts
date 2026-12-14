import { requireSupabase } from '@/lib/supabase'
import type { BudgetBucket, CategoryInsert, CategoryKind } from '@/types/database'
import type { Category } from '@/types/domain'
import { requireData, throwDb, unwrap } from './base'
import { toCategory } from './mappers'

export type CategoryInput = {
  name: string
  kind: CategoryKind
  bucket: BudgetBucket | null
  color: string
}

export async function listCategories(): Promise<Category[]> {
  const rows = await unwrap(
    requireSupabase()
      .from('categories')
      .select('*')
      .order('kind', { ascending: true })
      .order('name', { ascending: true }),
  )
  return (rows ?? []).map(toCategory)
}

export async function createCategory(input: CategoryInput): Promise<Category> {
  const row = await unwrap(
    requireSupabase()
      .from('categories')
      .insert({
        name: input.name.trim(),
        kind: input.kind,
        bucket: input.kind === 'expense' ? (input.bucket ?? 'wants') : null,
        color: input.color,
      })
      .select('*')
      .single(),
  )
  return toCategory(requireData(row, 'No se pudo crear la categoría.'))
}

export async function updateCategory(
  id: string,
  input: Partial<CategoryInput> & { isActive?: boolean },
): Promise<Category> {
  const payload: Partial<CategoryInsert> = {}
  if (input.name !== undefined) payload.name = input.name.trim()
  if (input.bucket !== undefined) payload.bucket = input.bucket
  if (input.color !== undefined) payload.color = input.color
  if (input.isActive !== undefined) payload.is_active = input.isActive

  const row = await unwrap(
    requireSupabase().from('categories').update(payload).eq('id', id).select('*').single(),
  )
  return toCategory(requireData(row, 'No se pudo actualizar la categoría.'))
}

export async function setCategoryActive(id: string, isActive: boolean): Promise<Category> {
  return updateCategory(id, { isActive })
}

export type CategoryUsage = {
  transactions: number
  budgets: number
  recurring: number
}

/** Dependencias de una categoría antes de eliminarla. */
export async function getCategoryUsage(id: string): Promise<CategoryUsage> {
  const client = requireSupabase()
  const [transactions, budgets, recurring] = await Promise.all([
    client.from('transactions').select('id', { count: 'exact', head: true }).eq('category_id', id),
    client.from('budgets').select('id', { count: 'exact', head: true }).eq('category_id', id),
    client
      .from('recurring_expenses')
      .select('id', { count: 'exact', head: true })
      .eq('category_id', id),
  ])
  if (transactions.error) throwDb(transactions.error)
  if (budgets.error) throwDb(budgets.error)
  if (recurring.error) throwDb(recurring.error)
  return {
    transactions: transactions.count ?? 0,
    budgets: budgets.count ?? 0,
    recurring: recurring.count ?? 0,
  }
}

export async function deleteCategorySafely(
  id: string,
  replacementId: string | null,
): Promise<void> {
  await unwrap(
    requireSupabase().rpc('delete_category_safely', {
      p_category_id: id,
      p_replacement_id: replacementId,
    }),
  )
}
