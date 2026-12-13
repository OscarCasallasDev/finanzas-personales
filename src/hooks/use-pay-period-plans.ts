import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query-keys'
import {
  listPayPeriodPlans,
  upsertPayPeriodPlan,
  type PayPeriodPlanInput,
} from '@/services/pay-period-plans.service'

export function usePayPeriodPlans() {
  return useQuery({ queryKey: queryKeys.payPeriodPlans, queryFn: listPayPeriodPlans })
}

export function useUpsertPayPeriodPlan() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: PayPeriodPlanInput) => upsertPayPeriodPlan(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.payPeriodPlans })
    },
  })
}
