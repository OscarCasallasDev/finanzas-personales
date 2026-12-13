import { numericFromCents } from '@/lib/money'
import { requireSupabase } from '@/lib/supabase'
import type {
  CardInstallmentActualInsert,
  CardInterestRateInsert,
  CardPurchaseInsert,
  CreditCardInsert,
} from '@/types/database'
import type {
  CardInstallmentActual,
  CardInterestRate,
  CardPayment,
  CardPurchase,
  CreditCard,
} from '@/types/domain'
import { requireData, unwrap } from './base'
import {
  toCardInstallmentActual,
  toCardInterestRate,
  toCardPayment,
  toCardPurchase,
  toCreditCard,
} from './mappers'

export type CreditCardInput = {
  name: string
  issuer: string
  brand: string
  lastFour: string | null
  statementDay: number
  paymentDueDay: number | null
  statementConfirmed: boolean
  paymentDueConfirmed: boolean
}

export type CardRateInput = {
  cardId: string
  monthlyRate: number
  annualEffectiveRate: number | null
  effectiveFrom: string
  source: string | null
  isConfirmed: boolean
}

export type CardPurchaseInput = {
  cardId: string
  name: string
  capitalCents: number
  installments: number
  purchaseDate: string | null
  firstStatementDate: string | null
  bankInstallmentAmountCents: number | null
  interestRateId: string | null
  notes: string | null
}

export type CardActualInput = {
  purchaseId: string
  installmentNumber: number
  statementDate: string | null
  dueDate: string | null
  principalCents: number
  interestCents: number
  totalCents: number
  paidDate: string | null
  note: string | null
}

export async function listCreditCards(): Promise<CreditCard[]> {
  const rows = await unwrap(
    requireSupabase().from('credit_cards').select('*').order('created_at', { ascending: true }),
  )
  return (rows ?? []).map(toCreditCard)
}

export async function createCreditCard(input: CreditCardInput): Promise<CreditCard> {
  const row = await unwrap(
    requireSupabase()
      .from('credit_cards')
      .insert({
        name: input.name.trim(),
        issuer: input.issuer.trim() || 'BBVA',
        brand: input.brand.trim() || 'Mastercard',
        last_four: input.lastFour?.trim() || null,
        statement_day: input.statementDay,
        payment_due_day: input.paymentDueDay,
        statement_confirmed: input.statementConfirmed,
        payment_due_confirmed: input.paymentDueConfirmed,
      })
      .select('*')
      .single(),
  )
  return toCreditCard(requireData(row, 'No se pudo crear la tarjeta.'))
}

export async function updateCreditCard(
  id: string,
  input: Partial<CreditCardInput> & { isActive?: boolean },
): Promise<CreditCard> {
  const payload: Partial<CreditCardInsert> = {}
  if (input.name !== undefined) payload.name = input.name.trim()
  if (input.issuer !== undefined) payload.issuer = input.issuer.trim()
  if (input.brand !== undefined) payload.brand = input.brand.trim()
  if (input.lastFour !== undefined) payload.last_four = input.lastFour?.trim() || null
  if (input.statementDay !== undefined) payload.statement_day = input.statementDay
  if (input.paymentDueDay !== undefined) payload.payment_due_day = input.paymentDueDay
  if (input.statementConfirmed !== undefined) {
    payload.statement_confirmed = input.statementConfirmed
  }
  if (input.paymentDueConfirmed !== undefined) {
    payload.payment_due_confirmed = input.paymentDueConfirmed
  }
  if (input.isActive !== undefined) payload.is_active = input.isActive

  const row = await unwrap(
    requireSupabase().from('credit_cards').update(payload).eq('id', id).select('*').single(),
  )
  return toCreditCard(requireData(row, 'No se pudo actualizar la tarjeta.'))
}

export async function listCardRates(): Promise<CardInterestRate[]> {
  const rows = await unwrap(
    requireSupabase()
      .from('card_interest_rates')
      .select('*')
      .order('effective_from', { ascending: false }),
  )
  return (rows ?? []).map(toCardInterestRate)
}

export async function createCardRate(input: CardRateInput): Promise<CardInterestRate> {
  const row = await unwrap(
    requireSupabase()
      .from('card_interest_rates')
      .insert({
        card_id: input.cardId,
        monthly_rate: input.monthlyRate,
        annual_effective_rate: input.annualEffectiveRate,
        effective_from: input.effectiveFrom,
        source: input.source?.trim() || null,
        is_confirmed: input.isConfirmed,
      })
      .select('*')
      .single(),
  )
  return toCardInterestRate(requireData(row, 'No se pudo guardar la tasa.'))
}

export async function updateCardRate(
  id: string,
  input: Partial<CardRateInput>,
): Promise<CardInterestRate> {
  const payload: Partial<CardInterestRateInsert> = {}
  if (input.monthlyRate !== undefined) payload.monthly_rate = input.monthlyRate
  if (input.annualEffectiveRate !== undefined) {
    payload.annual_effective_rate = input.annualEffectiveRate
  }
  if (input.effectiveFrom !== undefined) payload.effective_from = input.effectiveFrom
  if (input.source !== undefined) payload.source = input.source?.trim() || null
  if (input.isConfirmed !== undefined) payload.is_confirmed = input.isConfirmed

  const row = await unwrap(
    requireSupabase()
      .from('card_interest_rates')
      .update(payload)
      .eq('id', id)
      .select('*')
      .single(),
  )
  return toCardInterestRate(requireData(row, 'No se pudo actualizar la tasa.'))
}

export async function listCardPurchases(): Promise<CardPurchase[]> {
  const rows = await unwrap(
    requireSupabase().from('card_purchases').select('*').order('created_at', { ascending: true }),
  )
  return (rows ?? []).map(toCardPurchase)
}

export async function createCardPurchase(input: CardPurchaseInput): Promise<CardPurchase> {
  const row = await unwrap(
    requireSupabase()
      .from('card_purchases')
      .insert({
        card_id: input.cardId,
        name: input.name.trim(),
        capital: numericFromCents(input.capitalCents),
        installments: input.installments,
        purchase_date: input.purchaseDate,
        first_statement_date: input.firstStatementDate,
        bank_installment_amount:
          input.bankInstallmentAmountCents === null
            ? null
            : numericFromCents(input.bankInstallmentAmountCents),
        interest_rate_id: input.interestRateId,
        notes: input.notes?.trim() || null,
      })
      .select('*')
      .single(),
  )
  return toCardPurchase(requireData(row, 'No se pudo registrar la compra.'))
}

export async function updateCardPurchase(
  id: string,
  input: Partial<CardPurchaseInput> & { isCancelled?: boolean },
): Promise<CardPurchase> {
  const payload: Partial<CardPurchaseInsert> = {}
  if (input.name !== undefined) payload.name = input.name.trim()
  if (input.capitalCents !== undefined) payload.capital = numericFromCents(input.capitalCents)
  if (input.installments !== undefined) payload.installments = input.installments
  if (input.purchaseDate !== undefined) payload.purchase_date = input.purchaseDate
  if (input.firstStatementDate !== undefined) {
    payload.first_statement_date = input.firstStatementDate
  }
  if (input.bankInstallmentAmountCents !== undefined) {
    payload.bank_installment_amount =
      input.bankInstallmentAmountCents === null
        ? null
        : numericFromCents(input.bankInstallmentAmountCents)
  }
  if (input.interestRateId !== undefined) payload.interest_rate_id = input.interestRateId
  if (input.notes !== undefined) payload.notes = input.notes?.trim() || null
  if (input.isCancelled !== undefined) payload.is_cancelled = input.isCancelled

  const row = await unwrap(
    requireSupabase().from('card_purchases').update(payload).eq('id', id).select('*').single(),
  )
  return toCardPurchase(requireData(row, 'No se pudo actualizar la compra.'))
}

export async function deleteCardPurchase(id: string): Promise<void> {
  await unwrap(requireSupabase().from('card_purchases').delete().eq('id', id))
}

export async function listCardActuals(): Promise<CardInstallmentActual[]> {
  const rows = await unwrap(
    requireSupabase()
      .from('card_installment_actuals')
      .select('*')
      .order('purchase_id', { ascending: true })
      .order('installment_number', { ascending: true }),
  )
  return (rows ?? []).map(toCardInstallmentActual)
}

export async function upsertCardActual(input: CardActualInput): Promise<CardInstallmentActual> {
  const payload: CardInstallmentActualInsert = {
    purchase_id: input.purchaseId,
    installment_number: input.installmentNumber,
    statement_date: input.statementDate,
    due_date: input.dueDate,
    principal: numericFromCents(input.principalCents),
    interest: numericFromCents(input.interestCents),
    total: numericFromCents(input.totalCents),
    paid_date: input.paidDate,
    note: input.note?.trim() || null,
  }
  const row = await unwrap(
    requireSupabase()
      .from('card_installment_actuals')
      .upsert(payload, { onConflict: 'purchase_id,installment_number' })
      .select('*')
      .single(),
  )
  return toCardInstallmentActual(requireData(row, 'No se pudo guardar la cuota real.'))
}

export async function deleteCardActual(id: string): Promise<void> {
  await unwrap(requireSupabase().from('card_installment_actuals').delete().eq('id', id))
}

export async function listCardPayments(): Promise<CardPayment[]> {
  const rows = await unwrap(
    requireSupabase()
      .from('card_payments')
      .select('*')
      .order('date', { ascending: false })
      .order('created_at', { ascending: false }),
  )
  return (rows ?? []).map(toCardPayment)
}

export async function registerCardPayment(input: {
  cardId: string
  amountCents: number
  interestCents: number
  date: string
  accountId: string
  note: string | null
}): Promise<string> {
  const data = await unwrap(
    requireSupabase().rpc('register_card_payment', {
      p_card_id: input.cardId,
      p_amount: numericFromCents(input.amountCents),
      p_interest: numericFromCents(input.interestCents),
      p_date: input.date,
      p_account_id: input.accountId,
      p_note: input.note?.trim() || null,
    }),
  )
  return requireData(data, 'No se pudo registrar el pago de la tarjeta.')
}

export async function deleteCardPayment(id: string): Promise<void> {
  await unwrap(requireSupabase().rpc('delete_card_payment', { p_payment_id: id }))
}
