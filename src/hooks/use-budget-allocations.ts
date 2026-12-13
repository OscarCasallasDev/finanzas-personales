import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query-keys'
import {
  deleteBudgetAllocation,
  listBudgetAllocations,
  upsertBudgetAllocation,
} from '@/services/budget-allocations.service'
import type { PayPeriod } from '@/types/database'

export function useBudgetAllocations() {
  return useQuery({ queryKey: queryKeys.budgetAllocations, queryFn: listBudgetAllocations })
}

export function useUpsertBudgetAllocation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { budgetId: string; period: PayPeriod; amountCents: number }) =>
      upsertBudgetAllocation(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.budgetAllocations })
    },
  })
}

export function useDeleteBudgetAllocation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteBudgetAllocation(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.budgetAllocations })
    },
  })
}
