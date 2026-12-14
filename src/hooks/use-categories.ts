import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query-keys'
import {
  createCategory,
  deleteCategorySafely,
  getCategoryUsage,
  listCategories,
  setCategoryActive,
  updateCategory,
  type CategoryInput,
} from '@/services/categories.service'

export function useCategories() {
  return useQuery({ queryKey: queryKeys.categories, queryFn: listCategories })
}

export function useCreateCategory() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CategoryInput) => createCategory(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories })
    },
  })
}

export function useUpdateCategory() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: string
      input: Partial<CategoryInput> & { isActive?: boolean }
    }) => updateCategory(id, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories })
    },
  })
}

export function useSetCategoryActive() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      setCategoryActive(id, isActive),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories })
    },
  })
}

export function useCategoryUsage(id: string | null, enabled = true) {
  return useQuery({
    queryKey: queryKeys.categoryUsage(id ?? 'none'),
    queryFn: () => getCategoryUsage(id as string),
    enabled: Boolean(id) && enabled,
    retry: false,
  })
}

export function useDeleteCategorySafely() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, replacementId }: { id: string; replacementId: string | null }) =>
      deleteCategorySafely(id, replacementId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories })
      void queryClient.invalidateQueries({ queryKey: queryKeys.transactions })
      void queryClient.invalidateQueries({ queryKey: ['budgets'] })
      void queryClient.invalidateQueries({ queryKey: queryKeys.budgetAllocations })
      void queryClient.invalidateQueries({ queryKey: queryKeys.recurringExpenses })
      void queryClient.invalidateQueries({ queryKey: queryKeys.recurringPriceHistory })
    },
  })
}
