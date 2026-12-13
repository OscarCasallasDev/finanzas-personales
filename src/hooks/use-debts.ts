import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query-keys'
import {
  addDebtPayment,
  createDebt,
  deleteDebt,
  deleteDebtPayment,
  listDebtPayments,
  listDebts,
  updateDebt,
  type DebtInput,
  type DebtPaymentInput,
} from '@/services/debts.service'

export function useDebts() {
  return useQuery({ queryKey: queryKeys.debts, queryFn: listDebts })
}

export function useDebtPayments() {
  return useQuery({ queryKey: queryKeys.debtPayments, queryFn: listDebtPayments })
}

function useDebtInvalidation() {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.debts })
    void queryClient.invalidateQueries({ queryKey: queryKeys.debtPayments })
    void queryClient.invalidateQueries({ queryKey: queryKeys.transactions })
  }
}

export function useCreateDebt() {
  const invalidate = useDebtInvalidation()
  return useMutation({
    mutationFn: (input: DebtInput) => createDebt(input),
    onSuccess: invalidate,
  })
}

export function useUpdateDebt() {
  const invalidate = useDebtInvalidation()
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<DebtInput> }) =>
      updateDebt(id, input),
    onSuccess: invalidate,
  })
}

export function useDeleteDebt() {
  const invalidate = useDebtInvalidation()
  return useMutation({
    mutationFn: (id: string) => deleteDebt(id),
    onSuccess: invalidate,
  })
}

export function useAddDebtPayment() {
  const invalidate = useDebtInvalidation()
  return useMutation({
    mutationFn: (input: DebtPaymentInput) => addDebtPayment(input),
    onSuccess: invalidate,
  })
}

export function useDeleteDebtPayment() {
  const invalidate = useDebtInvalidation()
  return useMutation({
    mutationFn: (id: string) => deleteDebtPayment(id),
    onSuccess: invalidate,
  })
}
