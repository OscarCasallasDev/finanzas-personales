import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query-keys'
import { requireSupabase } from '@/lib/supabase'
import {
  createReserveTarget,
  deleteReserveAllocation,
  deleteReserveTarget,
  ensureCardReserveTarget,
  listReserveAllocations,
  listReserveTargets,
  updateReserveTarget,
  upsertReserveAllocation,
  type ReserveAllocationInput,
  type ReserveTargetInput,
} from '@/services/reserves.service'

/** La fase 3 (reservas, préstamos, borrado seguro) requiere su migración. */
export function usePhase3Ready() {
  const query = useQuery({
    queryKey: queryKeys.phase3Ready,
    queryFn: async () => {
      const { error } = await requireSupabase().from('reserve_targets').select('id').limit(1)
      return !error
    },
    retry: false,
    staleTime: 5 * 60_000,
  })
  return query.data === true
}

export function useReserveTargets(enabled = true) {
  return useQuery({
    queryKey: queryKeys.reserveTargets,
    queryFn: listReserveTargets,
    enabled,
    retry: false,
  })
}

export function useReserveAllocations(enabled = true) {
  return useQuery({
    queryKey: queryKeys.reserveAllocations,
    queryFn: listReserveAllocations,
    enabled,
    retry: false,
  })
}

function useReserveInvalidation() {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.reserveTargets })
    void queryClient.invalidateQueries({ queryKey: queryKeys.reserveAllocations })
    void queryClient.invalidateQueries({ queryKey: queryKeys.phase3Ready })
  }
}

export function useCreateReserveTarget() {
  const invalidate = useReserveInvalidation()
  return useMutation({
    mutationFn: (input: ReserveTargetInput) => createReserveTarget(input),
    onSuccess: invalidate,
  })
}

export function useUpdateReserveTarget() {
  const invalidate = useReserveInvalidation()
  return useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: string
      input: Partial<ReserveTargetInput> & { isActive?: boolean }
    }) => updateReserveTarget(id, input),
    onSuccess: invalidate,
  })
}

export function useDeleteReserveTarget() {
  const invalidate = useReserveInvalidation()
  return useMutation({
    mutationFn: (id: string) => deleteReserveTarget(id),
    onSuccess: invalidate,
  })
}

export function useUpsertReserveAllocation() {
  const invalidate = useReserveInvalidation()
  return useMutation({
    mutationFn: (input: ReserveAllocationInput) => upsertReserveAllocation(input),
    onSuccess: invalidate,
  })
}

export function useDeleteReserveAllocation() {
  const invalidate = useReserveInvalidation()
  return useMutation({
    mutationFn: (id: string) => deleteReserveAllocation(id),
    onSuccess: invalidate,
  })
}

export function useEnsureCardReserveTarget() {
  const invalidate = useReserveInvalidation()
  return useMutation({
    mutationFn: (input: {
      cardId: string
      name: string
      targetAmountCents: number
      dueDate: string | null
    }) => ensureCardReserveTarget(input),
    onSuccess: invalidate,
  })
}
