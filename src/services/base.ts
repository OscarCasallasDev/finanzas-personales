import type { PostgrestError } from '@supabase/supabase-js'
import { AppError, toErrorMessage } from '@/lib/utils'

export function throwDb(error: PostgrestError): never {
  throw new AppError(toErrorMessage(error), { code: error.code, cause: error })
}

export async function unwrap<T>(
  promise: PromiseLike<{ data: T | null; error: PostgrestError | null }>,
): Promise<T | null> {
  const { data, error } = await promise
  if (error) throwDb(error)
  return data
}

export function requireData<T>(
  value: T | null | undefined,
  message = 'No se encontró el registro.',
): NonNullable<T> {
  if (value === null || value === undefined) throw new AppError(message)
  return value as NonNullable<T>
}
