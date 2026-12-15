import { addMonthsToPeriod, makeISODate } from '@/lib/dates'
import { percentOf, sumCents } from '@/lib/money'
import type { Category, PayPeriodRef, Transaction } from '@/types/domain'
import { isSamePayPeriod, transactionPayPeriod } from './pay-periods'

export type ExpenseGroupKey =
  | 'subscriptions'
  | 'health'
  | 'food'
  | 'transport'
  | 'personal'
  | 'debts'
  | 'other'

export const EXPENSE_GROUP_LABELS: Record<ExpenseGroupKey, string> = {
  subscriptions: 'Suscripciones',
  health: 'Salud y gimnasio',
  food: 'Alimentación',
  transport: 'Gasolina y transporte',
  personal: 'Gastos personales',
  debts: 'Deudas',
  other: 'Otros gastos',
}

const GROUP_ORDER: ExpenseGroupKey[] = [
  'subscriptions',
  'health',
  'food',
  'transport',
  'personal',
  'debts',
  'other',
]

function normalizeName(name: string): string {
  return name
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

export function expenseGroupForCategoryName(name: string | null | undefined): ExpenseGroupKey {
  const key = normalizeName(name ?? '')
  if (key.includes('suscrip')) return 'subscriptions'
  if (key.includes('salud') || key.includes('gimnasio') || key.includes('medic')) return 'health'
  if (key.includes('aliment') || key.includes('domicilio') || key.includes('mercado')) return 'food'
  if (key.includes('gasolina') || key.includes('transport')) return 'transport'
  if (
    key.includes('compra') ||
    key.includes('entreten') ||
    key.includes('regalo') ||
    key.includes('personal')
  ) {
    return 'personal'
  }
  if (key.includes('deuda') || key.includes('tarjeta')) return 'debts'
  return 'other'
}

export type ExpenseGroupStat = {
  key: ExpenseGroupKey
  label: string
  amountCents: number
  shareOfIncomePct: number
  previousMonthCents: number
  changePct: number | null
  midCents: number
  endCents: number
}

function monthKey(year: number, month: number): string {
  return makeISODate(year, month, 1).slice(0, 7)
}

function expenseGroupForTransaction(
  transaction: Transaction,
  categoriesById: ReadonlyMap<string, Category>,
): ExpenseGroupKey | null {
  if (transaction.type !== 'expense' || transaction.status !== 'settled') return null
  const category = transaction.categoryId ? categoriesById.get(transaction.categoryId) : undefined
  return expenseGroupForCategoryName(category?.name)
}

/** Estadísticas por grupo de gasto con ingresos reales del mes como denominador. */
export function buildExpenseGroupStats(args: {
  year: number
  month: number
  transactions: readonly Transaction[]
  categories: readonly Category[]
}): { incomeCents: number; groups: ExpenseGroupStat[] } {
  const { year, month, transactions, categories } = args
  const categoriesById = new Map(categories.map((category) => [category.id, category]))
  const currentPrefix = monthKey(year, month)
  const previous = addMonthsToPeriod({ year, month }, -1)
  const previousPrefix = monthKey(previous.year, previous.month)
  const midRef: PayPeriodRef = { year, month, period: 'mid' }
  const endRef: PayPeriodRef = { year, month, period: 'end' }

  const incomeCents = sumCents(
    transactions
      .filter(
        (transaction) =>
          transaction.type === 'income' &&
          transaction.status === 'settled' &&
          !transaction.isLoanIncome &&
          transaction.date.startsWith(currentPrefix),
      )
      .map((transaction) => transaction.amountCents),
  )

  const totals = new Map<ExpenseGroupKey, ExpenseGroupStat>()
  for (const key of GROUP_ORDER) {
    totals.set(key, {
      key,
      label: EXPENSE_GROUP_LABELS[key],
      amountCents: 0,
      shareOfIncomePct: 0,
      previousMonthCents: 0,
      changePct: null,
      midCents: 0,
      endCents: 0,
    })
  }

  for (const transaction of transactions) {
    const group = expenseGroupForTransaction(transaction, categoriesById)
    if (!group) continue
    const stat = totals.get(group)
    if (!stat) continue
    if (transaction.date.startsWith(currentPrefix)) {
      stat.amountCents += transaction.amountCents
      const period = transactionPayPeriod(transaction)
      if (isSamePayPeriod(period, midRef)) stat.midCents += transaction.amountCents
      else if (isSamePayPeriod(period, endRef)) stat.endCents += transaction.amountCents
    } else if (transaction.date.startsWith(previousPrefix)) {
      stat.previousMonthCents += transaction.amountCents
    }
  }

  const groups = GROUP_ORDER.map((key) => {
    const stat = totals.get(key) as ExpenseGroupStat
    return {
      ...stat,
      shareOfIncomePct: incomeCents > 0 ? percentOf(stat.amountCents, incomeCents) : 0,
      changePct:
        stat.previousMonthCents > 0
          ? ((stat.amountCents - stat.previousMonthCents) / stat.previousMonthCents) * 100
          : stat.amountCents > 0
            ? null
            : 0,
    }
  })

  return { incomeCents, groups }
}
