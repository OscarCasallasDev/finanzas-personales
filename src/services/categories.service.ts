import { requireSupabase } from '@/lib/supabase'
import type { BudgetBucket, CategoryInsert, CategoryKind } from '@/types/database'
import type { Category } from '@/types/domain'
import { requireData, unwrap } from './base'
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
