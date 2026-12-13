import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query-keys'
import {
  createRecurringExpense,
  deleteRecurringExpense,
  generateRecurringExpenses,
  listRecurringExpenses,
  listRecurringPriceHistory,
  updateRecurringExpense,
  type RecurringExpenseInput,
} from '@/services/recurring.service'

export function useRecurringExpenses() {
  return useQuery({
    queryKey: queryKeys.recurringExpenses,
    queryFn: listRecurringExpenses,
  })
}

export function useRecurringPriceHistory() {
  return useQuery({
    queryKey: queryKeys.recurringPriceHistory,
    queryFn: listRecurringPriceHistory,
  })
}

export function useCreateRecurringExpense() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: RecurringExpenseInput) => createRecurringExpense(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.recurringExpenses })
      void queryClient.invalidateQueries({ queryKey: queryKeys.recurringPriceHistory })
      void queryClient.invalidateQueries({ queryKey: queryKeys.transactions })
    },
  })
}

export function useUpdateRecurringExpense() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: string
      input: Partial<RecurringExpenseInput> & { isActive?: boolean }
    }) => updateRecurringExpense(id, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.recurringExpenses })
      void queryClient.invalidateQueries({ queryKey: queryKeys.recurringPriceHistory })
    },
  })
}

export function useDeleteRecurringExpense() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteRecurringExpense(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.recurringExpenses })
      void queryClient.invalidateQueries({ queryKey: queryKeys.transactions })
    },
  })
}

export function useGenerateRecurringExpenses() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ year, month }: { year: number; month: number }) =>
      generateRecurringExpenses(year, month),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.transactions })
    },
  })
}
