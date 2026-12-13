import { useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query-keys'
import { getProfile } from '@/services/profile.service'

export function useProfile() {
  return useQuery({ queryKey: queryKeys.profile, queryFn: getProfile })
}

export function useSeedInvalidation() {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.profile })
    void queryClient.invalidateQueries({ queryKey: queryKeys.incomeSchedules })
    void queryClient.invalidateQueries({ queryKey: queryKeys.recurringExpenses })
    void queryClient.invalidateQueries({ queryKey: queryKeys.recurringPriceHistory })
    void queryClient.invalidateQueries({ queryKey: queryKeys.debts })
    void queryClient.invalidateQueries({ queryKey: queryKeys.creditCards })
    void queryClient.invalidateQueries({ queryKey: queryKeys.cardRates })
    void queryClient.invalidateQueries({ queryKey: queryKeys.cardPurchases })
    void queryClient.invalidateQueries({ queryKey: queryKeys.transactions })
  }
}
