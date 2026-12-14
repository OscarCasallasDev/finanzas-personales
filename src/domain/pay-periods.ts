import { differenceInCalendarDays, parseISO } from 'date-fns'
import { addMonthsToPeriod, daysInMonth, makeISODate, todayISO } from '@/lib/dates'
import { percentOf, sumCents } from '@/lib/money'
import type {
  Budget,
  BudgetAllocation,
  Category,
  Debt,
  DebtPayment,
  IncomeSchedule,
  ObligationState,
  PayPeriod,
  PayPeriodPlan,
  PayPeriodRef,
  PayPeriodSummary,
  Period,
  PeriodBudgetRow,
  SavingsContribution,
  Transaction,
} from '@/types/domain'
import { budgetLevel } from './financial'

export const PAY_PERIOD_LABELS: Record<PayPeriod, string> = {
  mid: 'Quincena del 15',
  end: 'Fin de mes',
}

export function payPeriodKey(ref: PayPeriodRef): string {
  return `${ref.year}-${String(ref.month).padStart(2, '0')}-${ref.period}`
}

export function isSamePayPeriod(a: PayPeriodRef | null, b: PayPeriodRef | null): boolean {
  return Boolean(a && b && a.year === b.year && a.month === b.month && a.period === b.period)
}

export function payPeriodPayDate(ref: PayPeriodRef): string {
  const day = ref.period === 'mid' ? 15 : daysInMonth(ref.year, ref.month)
  return makeISODate(ref.year, ref.month, day)
}

/**
 * Ventana de obligaciones que cubre cada pago:
 * - Quincena del 15: días 15 a fin del mes ancla.
 * - Fin de mes: días 1 a 14 del mes siguiente.
 */
export function payPeriodWindow(ref: PayPeriodRef): { start: string; end: string } {
  if (ref.period === 'mid') {
    return {
      start: makeISODate(ref.year, ref.month, 15),
      end: makeISODate(ref.year, ref.month, daysInMonth(ref.year, ref.month)),
    }
  }
  const next = addMonthsToPeriod({ year: ref.year, month: ref.month }, 1)
  return {
    start: makeISODate(next.year, next.month, 1),
    end: makeISODate(next.year, next.month, 14),
  }
}

export function payPeriodLabel(ref: PayPeriodRef): string {
  const monthName = new Intl.DateTimeFormat('es-CO', { month: 'long' }).format(
    new Date(ref.year, ref.month - 1, 1),
  )
  const label = `${PAY_PERIOD_LABELS[ref.period]} · ${monthName} ${ref.year}`
  if (ref.period === 'end') {
    const window = payPeriodWindow(ref)
    return `${label} (cubre ${window.start.slice(8, 10)}/${window.start.slice(5, 7)} al ${window.end.slice(8, 10)}/${window.end.slice(5, 7)})`
  }
  return label
}

export function previousPayPeriod(ref: PayPeriodRef): PayPeriodRef {
  if (ref.period === 'mid') {
    const prev = addMonthsToPeriod({ year: ref.year, month: ref.month }, -1)
    return { ...prev, period: 'end' }
  }
  return { year: ref.year, month: ref.month, period: 'mid' }
}

export function nextPayPeriod(ref: PayPeriodRef): PayPeriodRef {
  if (ref.period === 'mid') {
    return { year: ref.year, month: ref.month, period: 'end' }
  }
  const next = addMonthsToPeriod({ year: ref.year, month: ref.month }, 1)
  return { ...next, period: 'mid' }
}

/** Quincena que cubre la fecha actual (1-14 usa el fin de mes anterior). */
export function currentPayPeriod(today = todayISO()): PayPeriodRef {
  const year = Number(today.slice(0, 4))
  const month = Number(today.slice(5, 7))
  const day = Number(today.slice(8, 10))
  const last = daysInMonth(year, month)
  if (day <= 14) {
    const prev = addMonthsToPeriod({ year, month }, -1)
    return { ...prev, period: 'end' }
  }
  if (day === last) return { year, month, period: 'end' }
  return { year, month, period: 'mid' }
}

export function payPeriodsForMonth(year: number, month: number): PayPeriodRef[] {
  return [
    { year, month, period: 'mid' },
    { year, month, period: 'end' },
  ]
}

/** Deriva la quincena de una fecha, respetando una asignación explícita. */
export function resolvePayPeriod(
  dateISO: string,
  options: {
    kind?: 'income' | 'expense' | 'contribution'
    period?: PayPeriod | null
    periodMonth?: string | null
  } = {},
): PayPeriodRef {
  const year = Number(dateISO.slice(0, 4))
  const month = Number(dateISO.slice(5, 7))
  const day = Number(dateISO.slice(8, 10))
  const last = daysInMonth(year, month)
  const kind = options.kind ?? 'expense'

  if (options.period && options.periodMonth) {
    const anchor = options.periodMonth
    return {
      year: Number(anchor.slice(0, 4)),
      month: Number(anchor.slice(5, 7)),
      period: options.period,
    }
  }

  let period: PayPeriod
  if (options.period) {
    period = options.period
  } else if (kind === 'income' && day === last) {
    period = 'end'
  } else {
    period = day >= 15 ? 'mid' : 'end'
  }

  let anchorYear = year
  let anchorMonth = month
  if (period === 'end' && day <= 14) {
    const prev = addMonthsToPeriod({ year, month }, -1)
    anchorYear = prev.year
    anchorMonth = prev.month
  }
  return { year: anchorYear, month: anchorMonth, period }
}

export function transactionPayPeriod(transaction: Transaction): PayPeriodRef | null {
  if (transaction.type === 'transfer') return null
  return resolvePayPeriod(transaction.date, {
    kind: transaction.type === 'income' ? 'income' : 'expense',
    period: transaction.payPeriod,
    periodMonth: transaction.periodMonth,
  })
}

export function contributionPayPeriod(contribution: SavingsContribution): PayPeriodRef {
  return resolvePayPeriod(contribution.date, { kind: 'contribution' })
}

export function isDateInPayPeriodWindow(dateISO: string, ref: PayPeriodRef): boolean {
  const window = payPeriodWindow(ref)
  return dateISO >= window.start && dateISO <= window.end
}

export function scheduleMatchesPeriod(schedule: IncomeSchedule, ref: PayPeriodRef): boolean {
  if (!schedule.isActive) return false
  if (schedule.dayRule === 'day_15' && ref.period !== 'mid') return false
  if (schedule.dayRule === 'last_day' && ref.period !== 'end') return false
  const payDate = payPeriodPayDate(ref)
  return payDate >= schedule.startDate && (!schedule.endDate || payDate <= schedule.endDate)
}

export function expectedIncomeForPeriod(
  schedules: readonly IncomeSchedule[],
  ref: PayPeriodRef,
): number {
  return sumCents(
    schedules
      .filter((schedule) => scheduleMatchesPeriod(schedule, ref))
      .map((schedule) => schedule.amountCents),
  )
}

export function summarizePayPeriod(args: {
  ref: PayPeriodRef
  transactions: readonly Transaction[]
  contributions: readonly SavingsContribution[]
  schedules: readonly IncomeSchedule[]
  plan?: PayPeriodPlan | null
  cardReserveCents?: number
  debtsDueCents?: number
  reserveAllocationsCents?: number
}): PayPeriodSummary {
  const {
    ref,
    transactions,
    contributions,
    schedules,
    plan = null,
    cardReserveCents = 0,
    debtsDueCents = 0,
    reserveAllocationsCents = 0,
  } = args

  const periodTransactions = transactions.filter((transaction) =>
    isSamePayPeriod(transactionPayPeriod(transaction), ref),
  )
  const incomeTransactions = periodTransactions.filter(
    (transaction) => transaction.type === 'income',
  )
  const expenseTransactions = periodTransactions.filter(
    (transaction) => transaction.type === 'expense',
  )

  const settledIncomes = incomeTransactions.filter((transaction) => transaction.status === 'settled')
  const loanIncomeCents = sumCents(
    settledIncomes
      .filter((transaction) => transaction.isLoanIncome)
      .map((transaction) => transaction.amountCents),
  )
  const incomeReceivedCents = sumCents(
    settledIncomes
      .filter((transaction) => !transaction.isLoanIncome)
      .map((transaction) => transaction.amountCents),
  )
  const totalReceivedCents = incomeReceivedCents + loanIncomeCents
  const pendingIncomeCents = sumCents(
    incomeTransactions
      .filter((transaction) => transaction.status === 'pending')
      .map((transaction) => transaction.amountCents),
  )
  const expensePaidCents = sumCents(
    expenseTransactions
      .filter((transaction) => transaction.status === 'settled')
      .map((transaction) => transaction.amountCents),
  )
  const pendingObligationsCents = sumCents(
    expenseTransactions
      .filter((transaction) => transaction.status === 'pending')
      .map((transaction) => transaction.amountCents),
  )

  const savingsCents = sumCents(
    contributions
      .filter((contribution) => isSamePayPeriod(contributionPayPeriod(contribution), ref))
      .map((contribution) => contribution.amountCents),
  )

  const scheduleExpected = expectedIncomeForPeriod(schedules, ref)
  const expectedIncomeCents =
    plan?.expectedIncomeOverrideCents ??
    (schedules.length > 0 ? scheduleExpected : pendingIncomeCents)

  const committedCents =
    pendingObligationsCents +
    Math.max(0, cardReserveCents) +
    Math.max(0, debtsDueCents) +
    Math.max(0, reserveAllocationsCents)
  const reservedCents = committedCents + savingsCents
  const availableCents = totalReceivedCents - expensePaidCents - reservedCents
  const expectedAvailableCents = expectedIncomeCents - expensePaidCents - reservedCents

  return {
    ref,
    expectedIncomeCents,
    incomeReceivedCents,
    loanIncomeCents,
    totalReceivedCents,
    pendingIncomeCents,
    expensePaidCents,
    pendingObligationsCents,
    reserveAllocationsCents: Math.max(0, reserveAllocationsCents),
    savingsCents,
    plannedSavingsCents: plan?.plannedSavingsCents ?? 0,
    cardReserveCents: Math.max(0, cardReserveCents),
    debtsDueCents: Math.max(0, debtsDueCents),
    committedCents,
    reservedCents,
    availableCents,
    expectedAvailableCents,
    savingsRatePct:
      incomeReceivedCents > 0 ? percentOf(savingsCents, incomeReceivedCents) : 0,
    transactionCount: periodTransactions.length,
  }
}

export type MonthPayPeriodSummary = PayPeriodSummary & {
  periods: PayPeriodSummary[]
}

export function summarizeMonth(args: {
  year: number
  month: number
  transactions: readonly Transaction[]
  contributions: readonly SavingsContribution[]
  schedules: readonly IncomeSchedule[]
  plans?: readonly PayPeriodPlan[]
  cardReserveByPeriod?: Partial<Record<PayPeriod, number>>
  debtsDueByPeriod?: Partial<Record<PayPeriod, number>>
  reserveAllocationsByPeriod?: Partial<Record<PayPeriod, number>>
}): MonthPayPeriodSummary {
  const periods = payPeriodsForMonth(args.year, args.month).map((ref) => {
    const plan = args.plans?.find(
      (item) => item.period === ref.period && item.periodMonth === makeISODate(ref.year, ref.month, 1),
    )
    return summarizePayPeriod({
      ref,
      transactions: args.transactions,
      contributions: args.contributions,
      schedules: args.schedules,
      plan,
      cardReserveCents: args.cardReserveByPeriod?.[ref.period] ?? 0,
      debtsDueCents: args.debtsDueByPeriod?.[ref.period] ?? 0,
      reserveAllocationsCents: args.reserveAllocationsByPeriod?.[ref.period] ?? 0,
    })
  })

  const sum = (pick: (period: PayPeriodSummary) => number) =>
    sumCents(periods.map((period) => pick(period)))

  const incomeReceivedCents = sum((p) => p.incomeReceivedCents)
  const savingsCents = sum((p) => p.savingsCents)
  return {
    ref: { year: args.year, month: args.month, period: 'mid' },
    expectedIncomeCents: sum((p) => p.expectedIncomeCents),
    incomeReceivedCents,
    loanIncomeCents: sum((p) => p.loanIncomeCents),
    totalReceivedCents: sum((p) => p.totalReceivedCents),
    pendingIncomeCents: sum((p) => p.pendingIncomeCents),
    expensePaidCents: sum((p) => p.expensePaidCents),
    pendingObligationsCents: sum((p) => p.pendingObligationsCents),
    reserveAllocationsCents: sum((p) => p.reserveAllocationsCents),
    savingsCents,
    plannedSavingsCents: sum((p) => p.plannedSavingsCents),
    cardReserveCents: sum((p) => p.cardReserveCents),
    debtsDueCents: sum((p) => p.debtsDueCents),
    committedCents: sum((p) => p.committedCents),
    reservedCents: sum((p) => p.reservedCents),
    availableCents: sum((p) => p.availableCents),
    expectedAvailableCents: sum((p) => p.expectedAvailableCents),
    savingsRatePct: incomeReceivedCents > 0 ? percentOf(savingsCents, incomeReceivedCents) : 0,
    transactionCount: sum((p) => p.transactionCount),
    periods,
  }
}

/** Reserva de deudas personales cuyo vencimiento cae en la ventana quincenal. */
export function personalDebtReserveForPeriod(
  debts: readonly Debt[],
  payments: readonly DebtPayment[],
  ref: PayPeriodRef,
): number {
  return sumCents(
    debts
      .filter((debt) => debt.dueDate && isDateInPayPeriodWindow(debt.dueDate, ref))
      .map((debt) => {
        const paid = sumCents(
          payments
            .filter((payment) => payment.debtId === debt.id)
            .map((payment) => payment.amountCents),
        )
        return Math.max(0, debt.initialAmountCents - paid)
      }),
  )
}

export function obligationState(
  transaction: Transaction,
  today = todayISO(),
): ObligationState {
  if (transaction.status === 'settled') return 'paid'
  const dueDate = transaction.dueDate ?? transaction.date
  const days = differenceInCalendarDays(
    parseISO(`${dueDate}T00:00:00`),
    parseISO(`${today}T00:00:00`),
  )
  if (days < 0) return 'overdue'
  if (days <= 3) return 'due_soon'
  return 'pending'
}

export const OBLIGATION_STATE_LABELS: Record<ObligationState, string> = {
  pending: 'Pendiente',
  due_soon: 'Próximo a vencer',
  overdue: 'Vencido',
  paid: 'Pagado',
}

export function buildPeriodBudgetRows(args: {
  ref: PayPeriodRef
  budgets: readonly Budget[]
  allocations: readonly BudgetAllocation[]
  transactions: readonly Transaction[]
  categories: readonly Category[]
}): PeriodBudgetRow[] {
  const { ref, budgets, allocations, transactions, categories } = args
  const categoryMap = new Map(categories.map((category) => [category.id, category]))
  const monthBudgets = budgets.filter(
    (budget) => budget.year === ref.year && budget.month === ref.month,
  )
  const allocationByBudget = new Map(
    allocations
      .filter((allocation) => allocation.period === ref.period)
      .map((allocation) => [allocation.budgetId, allocation.amountCents]),
  )

  const periodExpenses = transactions.filter(
    (transaction) =>
      transaction.type === 'expense' &&
      transaction.status === 'settled' &&
      isSamePayPeriod(transactionPayPeriod(transaction), ref),
  )
  const spentByCategory = new Map<string, number>()
  for (const transaction of periodExpenses) {
    if (!transaction.categoryId) continue
    spentByCategory.set(
      transaction.categoryId,
      (spentByCategory.get(transaction.categoryId) ?? 0) + transaction.amountCents,
    )
  }

  return monthBudgets
    .map((budget) => {
      const category = categoryMap.get(budget.categoryId)
      const allocatedCents = allocationByBudget.get(budget.id) ?? 0
      const spentCents = spentByCategory.get(budget.categoryId) ?? 0
      const usedPct =
        allocatedCents > 0 ? percentOf(spentCents, allocatedCents) : spentCents > 0 ? 100 : 0
      return {
        budgetId: budget.id,
        categoryId: budget.categoryId,
        categoryName: category?.name ?? 'Categoría',
        color: category?.color ?? '#64748b',
        monthlyBudgetCents: budget.amountCents,
        allocatedCents,
        spentCents,
        remainingCents: allocatedCents - spentCents,
        usedPct,
        level: budgetLevel(usedPct),
      }
    })
    .sort((a, b) => b.usedPct - a.usedPct)
}

export function allocationSummary(
  budgetId: string,
  monthlyBudgetCents: number,
  allocations: readonly BudgetAllocation[],
): { midCents: number; endCents: number; totalCents: number; overAllocated: boolean } {
  const midCents = allocations.find(
    (allocation) => allocation.budgetId === budgetId && allocation.period === 'mid',
  )?.amountCents ?? 0
  const endCents = allocations.find(
    (allocation) => allocation.budgetId === budgetId && allocation.period === 'end',
  )?.amountCents ?? 0
  const totalCents = midCents + endCents
  return {
    midCents,
    endCents,
    totalCents,
    overAllocated: totalCents > monthlyBudgetCents,
  }
}

/** Ingresos esperados del mes ancla (ambas quincenas). */
export function expectedMonthlyIncome(
  schedules: readonly IncomeSchedule[],
  period: Period,
): number {
  return sumCents(
    payPeriodsForMonth(period.year, period.month).map((ref) =>
      expectedIncomeForPeriod(schedules, ref),
    ),
  )
}

/** Etiqueta del mes ancla, sin depender del período global. */
export function payPeriodMonthLabel(ref: PayPeriodRef): string {
  const date = makeISODate(ref.year, ref.month, 1)
  return new Intl.DateTimeFormat('es-CO', { month: 'long', year: 'numeric' }).format(
    parseISO(`${date}T00:00:00`),
  )
}
