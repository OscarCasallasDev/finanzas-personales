import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query-keys'
import {
  createCardPurchase,
  createCardRate,
  createCreditCard,
  deleteCardActual,
  deleteCardPayment,
  deleteCardPurchase,
  listCardActuals,
  listCardPayments,
  listCardPurchases,
  listCardRates,
  listCreditCards,
  registerCardPayment,
  updateCardPurchase,
  updateCardRate,
  updateCreditCard,
  upsertCardActual,
  type CardActualInput,
  type CardPurchaseInput,
  type CardRateInput,
  type CreditCardInput,
} from '@/services/credit-cards.service'

export function useCreditCards() {
  return useQuery({ queryKey: queryKeys.creditCards, queryFn: listCreditCards })
}

export function useCardRates() {
  return useQuery({ queryKey: queryKeys.cardRates, queryFn: listCardRates })
}

export function useCardPurchases() {
  return useQuery({ queryKey: queryKeys.cardPurchases, queryFn: listCardPurchases })
}

export function useCardActuals() {
  return useQuery({ queryKey: queryKeys.cardActuals, queryFn: listCardActuals })
}

export function useCardPayments() {
  return useQuery({ queryKey: queryKeys.cardPayments, queryFn: listCardPayments })
}

function useCardInvalidation() {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.creditCards })
    void queryClient.invalidateQueries({ queryKey: queryKeys.cardRates })
    void queryClient.invalidateQueries({ queryKey: queryKeys.cardPurchases })
    void queryClient.invalidateQueries({ queryKey: queryKeys.cardActuals })
    void queryClient.invalidateQueries({ queryKey: queryKeys.cardPayments })
    void queryClient.invalidateQueries({ queryKey: queryKeys.transactions })
  }
}

export function useCreateCreditCard() {
  const invalidate = useCardInvalidation()
  return useMutation({
    mutationFn: (input: CreditCardInput) => createCreditCard(input),
    onSuccess: invalidate,
  })
}

export function useUpdateCreditCard() {
  const invalidate = useCardInvalidation()
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<CreditCardInput> }) =>
      updateCreditCard(id, input),
    onSuccess: invalidate,
  })
}

export function useCreateCardRate() {
  const invalidate = useCardInvalidation()
  return useMutation({
    mutationFn: (input: CardRateInput) => createCardRate(input),
    onSuccess: invalidate,
  })
}

export function useUpdateCardRate() {
  const invalidate = useCardInvalidation()
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<CardRateInput> }) =>
      updateCardRate(id, input),
    onSuccess: invalidate,
  })
}

export function useCreateCardPurchase() {
  const invalidate = useCardInvalidation()
  return useMutation({
    mutationFn: (input: CardPurchaseInput) => createCardPurchase(input),
    onSuccess: invalidate,
  })
}

export function useUpdateCardPurchase() {
  const invalidate = useCardInvalidation()
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<CardPurchaseInput> }) =>
      updateCardPurchase(id, input),
    onSuccess: invalidate,
  })
}

export function useDeleteCardPurchase() {
  const invalidate = useCardInvalidation()
  return useMutation({
    mutationFn: (id: string) => deleteCardPurchase(id),
    onSuccess: invalidate,
  })
}

export function useUpsertCardActual() {
  const invalidate = useCardInvalidation()
  return useMutation({
    mutationFn: (input: CardActualInput) => upsertCardActual(input),
    onSuccess: invalidate,
  })
}

export function useDeleteCardActual() {
  const invalidate = useCardInvalidation()
  return useMutation({
    mutationFn: (id: string) => deleteCardActual(id),
    onSuccess: invalidate,
  })
}

export function useRegisterCardPayment() {
  const invalidate = useCardInvalidation()
  return useMutation({
    mutationFn: (input: {
      cardId: string
      amountCents: number
      interestCents: number
      date: string
      accountId: string
      note: string | null
    }) => registerCardPayment(input),
    onSuccess: invalidate,
  })
}

export function useDeleteCardPayment() {
  const invalidate = useCardInvalidation()
  return useMutation({
    mutationFn: (id: string) => deleteCardPayment(id),
    onSuccess: invalidate,
  })
}
