import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query-keys'
import {
  createTransaction,
  createTransfer,
  deleteTransaction,
  listTransactions,
  moveTransactionPeriod,
  registerLoanIncome,
  reopenObligation,
  settleObligation,
  updateTransaction,
  type LoanIncomeInput,
  type TransactionInput,
  type TransferInput,
} from '@/services/transactions.service'
import type { PayPeriod } from '@/types/database'
import type { Transaction } from '@/types/domain'

export function useTransactions() {
  return useQuery({ queryKey: queryKeys.transactions, queryFn: listTransactions })
}

export function useCreateTransaction() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: TransactionInput) => createTransaction(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.transactions })
    },
  })
}

export function useUpdateTransaction() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: TransactionInput }) =>
      updateTransaction(id, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.transactions })
    },
  })
}

export function useDeleteTransaction() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteTransaction(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.transactions })
    },
  })
}

export function useCreateTransfer() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: TransferInput) => createTransfer(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.transactions })
    },
  })
}

export function useSettleObligation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      transaction: Transaction
      paidDate: string
      amountCents: number
      accountId: string
    }) => settleObligation(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.transactions })
    },
  })
}

export function useReopenObligation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (transaction: Transaction) => reopenObligation(transaction),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.transactions })
    },
  })
}

export function useMoveTransactionPeriod() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      id,
      payPeriod,
      periodMonth,
    }: {
      id: string
      payPeriod: PayPeriod
      periodMonth: string
    }) => moveTransactionPeriod(id, payPeriod, periodMonth),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.transactions })
    },
  })
}

export function useRegisterLoanIncome() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: LoanIncomeInput) => registerLoanIncome(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.transactions })
      void queryClient.invalidateQueries({ queryKey: queryKeys.debts })
    },
  })
}
