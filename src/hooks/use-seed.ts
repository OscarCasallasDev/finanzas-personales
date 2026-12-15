import { useMutation, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query-keys'
import {
  bootstrapPhase4Data,
  ensurePhase4Month,
  seedPhase2Data,
} from '@/services/seed.service'
import { useSeedInvalidation } from './use-profile'

export function useSeedPhase2Data() {
  const invalidate = useSeedInvalidation()
  return useMutation({
    mutationFn: () => seedPhase2Data(),
    onSuccess: invalidate,
  })
}

export function useBootstrapPhase4Data() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => bootstrapPhase4Data(),
    onSuccess: () => {
      void queryClient.invalidateQueries()
    },
  })
}

export function useEnsurePhase4Month() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ year, month }: { year: number; month: number }) =>
      ensurePhase4Month(year, month),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.transactions })
      void queryClient.invalidateQueries({ queryKey: ['budgets'] })
      void queryClient.invalidateQueries({ queryKey: queryKeys.budgetAllocations })
    },
  })
}
