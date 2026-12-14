import { numericFromCents } from '@/lib/money'
import { requireSupabase } from '@/lib/supabase'
import type {
  ReserveAllocationInsert,
  ReserveKind,
  ReserveTargetInsert,
} from '@/types/database'
import type { ReserveAllocation, ReserveTarget } from '@/types/domain'
import { requireData, unwrap } from './base'
import { toReserveAllocation, toReserveTarget } from './mappers'

export type ReserveTargetInput = {
  name: string
  targetAmountCents: number
  dueDate: string | null
  kind: ReserveKind
  linkedId: string | null
  notes: string | null
}

export type ReserveAllocationInput = {
  targetId: string
  periodMonth: string
  period: 'mid' | 'end'
  amountCents: number
}

export async function listReserveTargets(): Promise<ReserveTarget[]> {
  const rows = await unwrap(
    requireSupabase()
      .from('reserve_targets')
      .select('*')
      .order('is_active', { ascending: false })
      .order('due_date', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true }),
  )
  return (rows ?? []).map(toReserveTarget)
}

export async function listReserveAllocations(): Promise<ReserveAllocation[]> {
  const rows = await unwrap(
    requireSupabase()
      .from('reserve_allocations')
      .select('*')
      .order('period_month', { ascending: true })
      .order('period', { ascending: true }),
  )
  return (rows ?? []).map(toReserveAllocation)
}

export async function createReserveTarget(input: ReserveTargetInput): Promise<ReserveTarget> {
  const row = await unwrap(
    requireSupabase()
      .from('reserve_targets')
      .insert({
        name: input.name.trim(),
        target_amount: numericFromCents(input.targetAmountCents),
        due_date: input.dueDate,
        kind: input.kind,
        linked_id: input.kind === 'card' ? input.linkedId : null,
        notes: input.notes?.trim() || null,
      })
      .select('*')
      .single(),
  )
  return toReserveTarget(requireData(row, 'No se pudo crear la reserva.'))
}

export async function updateReserveTarget(
  id: string,
  input: Partial<ReserveTargetInput> & { isActive?: boolean },
): Promise<ReserveTarget> {
  const payload: Partial<ReserveTargetInsert> = {}
  if (input.name !== undefined) payload.name = input.name.trim()
  if (input.targetAmountCents !== undefined) {
    payload.target_amount = numericFromCents(input.targetAmountCents)
  }
  if (input.dueDate !== undefined) payload.due_date = input.dueDate
  if (input.kind !== undefined) payload.kind = input.kind
  if (input.linkedId !== undefined) payload.linked_id = input.linkedId
  if (input.notes !== undefined) payload.notes = input.notes?.trim() || null
  if (input.isActive !== undefined) payload.is_active = input.isActive

  const row = await unwrap(
    requireSupabase().from('reserve_targets').update(payload).eq('id', id).select('*').single(),
  )
  return toReserveTarget(requireData(row, 'No se pudo actualizar la reserva.'))
}

export async function deleteReserveTarget(id: string): Promise<void> {
  await unwrap(requireSupabase().from('reserve_targets').delete().eq('id', id))
}

export async function upsertReserveAllocation(
  input: ReserveAllocationInput,
): Promise<ReserveAllocation> {
  const payload: ReserveAllocationInsert = {
    target_id: input.targetId,
    period_month: input.periodMonth,
    period: input.period,
    amount: numericFromCents(input.amountCents),
  }
  const row = await unwrap(
    requireSupabase()
      .from('reserve_allocations')
      .upsert(payload, { onConflict: 'target_id,period_month,period' })
      .select('*')
      .single(),
  )
  return toReserveAllocation(requireData(row, 'No se pudo guardar la reserva de la quincena.'))
}

export async function deleteReserveAllocation(id: string): Promise<void> {
  await unwrap(requireSupabase().from('reserve_allocations').delete().eq('id', id))
}

/** Crea o actualiza la reserva activa de una tarjeta (una por tarjeta). */
export async function ensureCardReserveTarget(input: {
  cardId: string
  name: string
  targetAmountCents: number
  dueDate: string | null
}): Promise<ReserveTarget> {
  const rows = await unwrap(
    requireSupabase()
      .from('reserve_targets')
      .select('*')
      .eq('kind', 'card')
      .eq('linked_id', input.cardId)
      .eq('is_active', true)
      .limit(1),
  )
  const existing = rows && rows.length > 0 ? toReserveTarget(rows[0]) : null
  if (existing) {
    return updateReserveTarget(existing.id, {
      name: input.name,
      targetAmountCents: input.targetAmountCents,
      dueDate: input.dueDate,
    })
  }
  return createReserveTarget({
    name: input.name,
    targetAmountCents: input.targetAmountCents,
    dueDate: input.dueDate,
    kind: 'card',
    linkedId: input.cardId,
    notes: null,
  })
}
