import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query-keys'
import {
  deleteBudget,
  getBudgetSettings,
  listBudgetsByYear,
  updateBudgetSettings,
  upsertBudget,
  type BudgetInput,
  type BudgetSettingsInput,
} from '@/services/budgets.service'

export function useBudgets(year: number) {
  return useQuery({
    queryKey: queryKeys.budgets(year),
    queryFn: () => listBudgetsByYear(year),
  })
}

export function useUpsertBudget() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: BudgetInput) => upsertBudget(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['budgets'] })
    },
  })
}

export function useDeleteBudget() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteBudget(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['budgets'] })
    },
  })
}

export function useBudgetSettings() {
  return useQuery({ queryKey: queryKeys.budgetSettings, queryFn: getBudgetSettings })
}

export function useUpdateBudgetSettings() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: BudgetSettingsInput) => updateBudgetSettings(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.budgetSettings })
    },
  })
}
