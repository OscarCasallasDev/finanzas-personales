import {
  MONTH_SHORT_LABELS,
  addDaysISO,
  addMonthsToPeriod,
  daysInMonth,
  isDateInPeriod,
  isDateInYear,
  makeISODate,
} from '@/lib/dates'
import { percentOf, sumCents } from '@/lib/money'
import type {
  Account,
  AlertLevel,
  Budget,
  BudgetProgress,
  BudgetSettings,
  Category,
  CategoryTotal,
  Debt,
  DebtPayment,
  DebtProgress,
  ExpenseKind,
  MonthPoint,
  Period,
  PeriodSummary,
  RecurringExpense,
  ReferenceRow,
  SavingsContribution,
  SavingsGoal,
  SavingsGoalProgress,
  Transaction,
  TransactionFilters,
} from '@/types/domain'

/* ------------------------------------------------------------------ */
/* Filtros                                                             */
/* ------------------------------------------------------------------ */

export function filterByPeriod<T extends { date: string }>(
  items: readonly T[],
  period: Period,
): T[] {
  return items.filter((item) => isDateInPeriod(item.date, period))
}

export function filterByYear<T extends { date: string }>(
  items: readonly T[],
  year: number,
): T[] {
  return items.filter((item) => isDateInYear(item.date, year))
}

export function filterTransactions(
  transactions: readonly Transaction[],
  filters: TransactionFilters,
): Transaction[] {
  const search = filters.search?.trim().toLocaleLowerCase('es-CO')

  return transactions.filter((transaction) => {
    if (filters.type && transaction.type !== filters.type) return false
    if (filters.status && transaction.status !== filters.status) return false
    if (filters.categoryId && transaction.categoryId !== filters.categoryId) return false
    if (filters.accountId) {
      const touchesAccount =
        transaction.accountId === filters.accountId ||
        transaction.transferAccountId === filters.accountId
      if (!touchesAccount) return false
    }
    if (filters.expenseKind && transaction.expenseKind !== filters.expenseKind) return false
    if (search) {
      const haystack = `${transaction.name} ${transaction.description ?? ''}`.toLocaleLowerCase(
        'es-CO',
      )
      if (!haystack.includes(search)) return false
    }
    return true
  })
}

export function transactionsForAccount(
  transactions: readonly Transaction[],
  accountId: string,
): Transaction[] {
  return transactions
    .filter(
      (transaction) =>
        transaction.accountId === accountId || transaction.transferAccountId === accountId,
    )
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
}

export function sortTransactionsDesc(transactions: readonly Transaction[]): Transaction[] {
  return [...transactions].sort(
    (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
  )
}

/* ------------------------------------------------------------------ */
/* Saldos y patrimonio                                                 */
/* ------------------------------------------------------------------ */

/**
 * Saldo de una cuenta = saldo inicial + ingresos recibidos − gastos pagados
 * ± transferencias confirmadas. Las pendientes no afectan el saldo.
 */
export function computeAccountBalance(
  account: Account,
  transactions: readonly Transaction[],
): number {
  let balance = account.initialBalanceCents
  for (const transaction of transactions) {
    if (transaction.status !== 'settled') continue
    if (transaction.type === 'income' && transaction.accountId === account.id) {
      balance += transaction.amountCents
    } else if (transaction.type === 'expense' && transaction.accountId === account.id) {
      balance -= transaction.amountCents
    } else if (transaction.type === 'transfer') {
      if (transaction.accountId === account.id) balance -= transaction.amountCents
      if (transaction.transferAccountId === account.id) balance += transaction.amountCents
    }
  }
  return balance
}

export function computeAccountBalances(
  accounts: readonly Account[],
  transactions: readonly Transaction[],
): Map<string, number> {
  const balances = new Map<string, number>()
  for (const account of accounts) {
    balances.set(account.id, computeAccountBalance(account, transactions))
  }
  return balances
}

/** Patrimonio líquido: suma de saldos de cuentas activas. */
export function netWorth(
  accounts: readonly Account[],
  transactions: readonly Transaction[],
): number {
  const balances = computeAccountBalances(accounts, transactions)
  return sumCents(
    accounts.filter((account) => account.isActive).map((account) => balances.get(account.id) ?? 0),
  )
}

/* ------------------------------------------------------------------ */
/* Resúmenes de período                                                */
/* ------------------------------------------------------------------ */

export type SettledSummary = {
  incomeCents: number
  loanIncomeCents: number
  pendingIncomeCents: number
  expenseCents: number
  pendingExpenseCents: number
  balanceCents: number
  transferCents: number
}

export function summarizeTransactions(transactions: readonly Transaction[]): SettledSummary {
  let incomeCents = 0
  let loanIncomeCents = 0
  let pendingIncomeCents = 0
  let expenseCents = 0
  let pendingExpenseCents = 0
  let transferCents = 0

  for (const transaction of transactions) {
    const settled = transaction.status === 'settled'
    if (transaction.type === 'income') {
      if (settled && transaction.isLoanIncome) loanIncomeCents += transaction.amountCents
      else if (settled) incomeCents += transaction.amountCents
      else pendingIncomeCents += transaction.amountCents
    } else if (transaction.type === 'expense') {
      if (settled) expenseCents += transaction.amountCents
      else pendingExpenseCents += transaction.amountCents
    } else if (settled) {
      transferCents += transaction.amountCents
    }
  }

  return {
    incomeCents,
    loanIncomeCents,
    pendingIncomeCents,
    expenseCents,
    pendingExpenseCents,
    balanceCents: incomeCents - expenseCents,
    transferCents,
  }
}

function withSavings(
  summary: SettledSummary,
  contributions: readonly SavingsContribution[],
): PeriodSummary {
  const savingsCents = sumCents(contributions.map((contribution) => contribution.amountCents))
  return {
    ...summary,
    savingsCents,
    savingsRatePct: summary.incomeCents > 0 ? percentOf(savingsCents, summary.incomeCents) : 0,
  }
}

export function summarizePeriod(
  transactions: readonly Transaction[],
  contributions: readonly SavingsContribution[],
  period: Period,
): PeriodSummary {
  return withSavings(
    summarizeTransactions(filterByPeriod(transactions, period)),
    filterByPeriod(contributions, period),
  )
}

export function summarizeYear(
  transactions: readonly Transaction[],
  contributions: readonly SavingsContribution[],
  year: number,
): PeriodSummary {
  return withSavings(
    summarizeTransactions(filterByYear(transactions, year)),
    filterByYear(contributions, year),
  )
}

export type ExpenseKindSummary = {
  fixedCents: number
  variableCents: number
  debtCents: number
  pendingFixedCents: number
  pendingVariableCents: number
}

export function expenseKindSummary(
  transactions: readonly Transaction[],
  period: Period,
): ExpenseKindSummary {
  const summary: ExpenseKindSummary = {
    fixedCents: 0,
    variableCents: 0,
    debtCents: 0,
    pendingFixedCents: 0,
    pendingVariableCents: 0,
  }

  for (const transaction of filterByPeriod(transactions, period)) {
    if (transaction.type !== 'expense') continue
    const kind: ExpenseKind = transaction.expenseKind ?? 'variable'
    if (transaction.status === 'pending') {
      if (kind === 'fixed') summary.pendingFixedCents += transaction.amountCents
      if (kind === 'variable') summary.pendingVariableCents += transaction.amountCents
      continue
    }
    if (kind === 'fixed') summary.fixedCents += transaction.amountCents
    else if (kind === 'variable') summary.variableCents += transaction.amountCents
    else summary.debtCents += transaction.amountCents
  }

  return summary
}

/* ------------------------------------------------------------------ */
/* Categorías                                                          */
/* ------------------------------------------------------------------ */

export function categoryBreakdown(
  transactions: readonly Transaction[],
  categories: readonly Category[],
  kind: 'income' | 'expense',
): CategoryTotal[] {
  const relevant = transactions.filter(
    (transaction) =>
      transaction.type === kind &&
      transaction.status === 'settled' &&
      !(kind === 'income' && transaction.isLoanIncome),
  )
  const total = sumCents(relevant.map((transaction) => transaction.amountCents))
  const categoryMap = new Map(categories.map((category) => [category.id, category]))
  const grouped = new Map<string | null, number>()

  for (const transaction of relevant) {
    grouped.set(
      transaction.categoryId,
      (grouped.get(transaction.categoryId) ?? 0) + transaction.amountCents,
    )
  }

  return [...grouped.entries()]
    .map(([categoryId, amountCents]) => {
      const category = categoryId ? categoryMap.get(categoryId) : undefined
      return {
        categoryId,
        name: category?.name ?? 'Sin categoría',
        color: category?.color ?? '#64748b',
        amountCents,
        sharePct: percentOf(amountCents, total),
      }
    })
    .filter((item) => item.amountCents > 0)
    .sort((a, b) => b.amountCents - a.amountCents)
}

/* ------------------------------------------------------------------ */
/* Series mensuales                                                    */
/* ------------------------------------------------------------------ */

export function monthlySeries(
  year: number,
  transactions: readonly Transaction[],
  contributions: readonly SavingsContribution[],
): MonthPoint[] {
  const yearTransactions = filterByYear(transactions, year)
  const yearContributions = filterByYear(contributions, year)

  return Array.from({ length: 12 }, (_, index) => {
    const month = index + 1
    const period = { year, month }
    const summary = summarizeTransactions(filterByPeriod(yearTransactions, period))
    const savingsCents = sumCents(
      filterByPeriod(yearContributions, period).map((contribution) => contribution.amountCents),
    )
    return {
      month,
      label: MONTH_SHORT_LABELS[index],
      incomeCents: summary.incomeCents,
      expenseCents: summary.expenseCents,
      balanceCents: summary.balanceCents,
      savingsCents,
    }
  })
}

/* ------------------------------------------------------------------ */
/* Presupuestos                                                        */
/* ------------------------------------------------------------------ */

export function budgetLevel(usedPct: number): AlertLevel {
  if (usedPct > 100) return 'exceeded'
  if (usedPct >= 100) return 'reached'
  if (usedPct >= 80) return 'warning'
  return 'ok'
}

export function buildBudgetProgress(
  budgets: readonly Budget[],
  transactions: readonly Transaction[],
  categories: readonly Category[],
  period: Period,
): BudgetProgress[] {
  const categoryMap = new Map(categories.map((category) => [category.id, category]))
  const periodTransactions = filterByPeriod(transactions, period).filter(
    (transaction) => transaction.type === 'expense' && transaction.status === 'settled',
  )
  const spentByCategory = new Map<string, number>()
  for (const transaction of periodTransactions) {
    if (!transaction.categoryId) continue
    spentByCategory.set(
      transaction.categoryId,
      (spentByCategory.get(transaction.categoryId) ?? 0) + transaction.amountCents,
    )
  }

  return budgets
    .filter((budget) => budget.year === period.year && budget.month === period.month)
    .map((budget) => {
      const category = categoryMap.get(budget.categoryId)
      const spentCents = spentByCategory.get(budget.categoryId) ?? 0
      const usedPct = budget.amountCents > 0 ? percentOf(spentCents, budget.amountCents) : spentCents > 0 ? 100 : 0
      return {
        budgetId: budget.id,
        categoryId: budget.categoryId,
        categoryName: category?.name ?? 'Categoría',
        color: category?.color ?? '#64748b',
        budgetCents: budget.amountCents,
        spentCents,
        remainingCents: budget.amountCents - spentCents,
        usedPct,
        level: budgetLevel(usedPct),
      }
    })
    .sort((a, b) => b.usedPct - a.usedPct)
}

export type BudgetTotals = {
  budgetCents: number
  spentCents: number
  remainingCents: number
  usedPct: number
  level: AlertLevel
}

export function summarizeBudgets(rows: readonly BudgetProgress[]): BudgetTotals {
  const budgetCents = sumCents(rows.map((row) => row.budgetCents))
  const spentCents = sumCents(rows.map((row) => row.spentCents))
  const usedPct = budgetCents > 0 ? percentOf(spentCents, budgetCents) : 0
  return {
    budgetCents,
    spentCents,
    remainingCents: budgetCents - spentCents,
    usedPct,
    level: budgetLevel(usedPct),
  }
}

export function bucketSpending(
  transactions: readonly Transaction[],
  categories: readonly Category[],
  period: Period,
): { needs: number; wants: number; unclassified: number } {
  const bucketByCategory = new Map(
    categories.map((category) => [category.id, category.bucket] as const),
  )
  let needs = 0
  let wants = 0
  let unclassified = 0

  for (const transaction of filterByPeriod(transactions, period)) {
    if (transaction.type !== 'expense' || transaction.status !== 'settled') continue
    const bucket = transaction.categoryId ? bucketByCategory.get(transaction.categoryId) : null
    if (bucket === 'needs') needs += transaction.amountCents
    else if (bucket === 'wants') wants += transaction.amountCents
    else unclassified += transaction.amountCents
  }

  return { needs, wants, unclassified }
}

export function buildReferenceDistribution(
  incomeCents: number,
  settings: BudgetSettings,
  spending: { needs: number; wants: number },
  savingsCents: number,
): ReferenceRow[] {
  const rows: Array<{
    key: ReferenceRow['key']
    label: string
    targetPct: number
    actualCents: number
  }> = [
    { key: 'needs', label: 'Necesidades', targetPct: settings.needsPct, actualCents: spending.needs },
    { key: 'wants', label: 'Deseos', targetPct: settings.wantsPct, actualCents: spending.wants },
    { key: 'savings', label: 'Ahorro', targetPct: settings.savingsPct, actualCents: savingsCents },
  ]

  return rows.map((row) => {
    const targetCents = Math.round((incomeCents * row.targetPct) / 100)
    const usedPct = targetCents > 0 ? percentOf(row.actualCents, targetCents) : 0
    const level: AlertLevel =
      row.key === 'savings'
        ? row.actualCents >= targetCents && targetCents > 0
          ? 'ok'
          : 'warning'
        : budgetLevel(usedPct)
    return {
      key: row.key,
      label: row.label,
      targetPct: row.targetPct,
      targetCents,
      actualCents: row.actualCents,
      usedPct,
      level,
    }
  })
}

/* ------------------------------------------------------------------ */
/* Ahorros                                                             */
/* ------------------------------------------------------------------ */

export function buildSavingsProgress(
  goals: readonly SavingsGoal[],
  contributions: readonly SavingsContribution[],
): SavingsGoalProgress[] {
  return goals
    .map((goal) => {
      const goalContributions = contributions.filter(
        (contribution) => contribution.goalId === goal.id,
      )
      const contributedCents = sumCents(
        goalContributions.map((contribution) => contribution.amountCents),
      )
      const transferredCents = sumCents(
        goalContributions
          .filter((contribution) => contribution.isTransfer)
          .map((contribution) => contribution.amountCents),
      )
      const lastContributionDate =
        goalContributions.map((contribution) => contribution.date).sort().at(-1) ?? null

      return {
        goal,
        contributedCents,
        transferredCents,
        reservedCents: contributedCents - transferredCents,
        remainingCents: Math.max(0, goal.targetAmountCents - contributedCents),
        progressPct: percentOf(contributedCents, goal.targetAmountCents),
        contributionCount: goalContributions.length,
        lastContributionDate,
      }
    })
    .sort((a, b) => {
      const order = { active: 0, completed: 1, cancelled: 2 } as const
      return order[a.goal.status] - order[b.goal.status] || b.contributedCents - a.contributedCents
    })
}

export function summarizeSavings(rows: readonly SavingsGoalProgress[]): {
  targetCents: number
  contributedCents: number
  transferredCents: number
  reservedCents: number
  activeCount: number
} {
  return {
    targetCents: sumCents(rows.map((row) => row.goal.targetAmountCents)),
    contributedCents: sumCents(rows.map((row) => row.contributedCents)),
    transferredCents: sumCents(rows.map((row) => row.transferredCents)),
    reservedCents: sumCents(rows.map((row) => row.reservedCents)),
    activeCount: rows.filter((row) => row.goal.status === 'active').length,
  }
}

/* ------------------------------------------------------------------ */
/* Deudas                                                              */
/* ------------------------------------------------------------------ */

export function buildDebtProgress(
  debts: readonly Debt[],
  payments: readonly DebtPayment[],
): DebtProgress[] {
  return debts
    .map((debt) => {
      const debtPayments = payments.filter((payment) => payment.debtId === debt.id)
      const paidCents = sumCents(debtPayments.map((payment) => payment.amountCents))
      const outstandingCents = Math.max(0, debt.initialAmountCents - paidCents)
      return {
        debt,
        paidCents,
        outstandingCents,
        progressPct: percentOf(paidCents, debt.initialAmountCents),
        paymentCount: debtPayments.length,
        lastPaymentDate: debtPayments.map((payment) => payment.date).sort().at(-1) ?? null,
        isPaid: outstandingCents <= 0,
      }
    })
    .sort((a, b) => {
      if (a.isPaid !== b.isPaid) return a.isPaid ? 1 : -1
      return (a.debt.dueDate ?? '9999-12-31').localeCompare(b.debt.dueDate ?? '9999-12-31')
    })
}

export function summarizeDebts(rows: readonly DebtProgress[]): {
  initialCents: number
  paidCents: number
  outstandingCents: number
} {
  return {
    initialCents: sumCents(rows.map((row) => row.debt.initialAmountCents)),
    paidCents: sumCents(rows.map((row) => row.paidCents)),
    outstandingCents: sumCents(rows.map((row) => row.outstandingCents)),
  }
}

/* ------------------------------------------------------------------ */
/* Recurrencias                                                        */
/* ------------------------------------------------------------------ */

/**
 * Fechas de vencimiento de una plantilla dentro de un mes. Réplica exacta de
 * `public.recurring_due_dates` en SQL, usada para previsualización y pruebas.
 * La generación real es idempotente por el índice único
 * (user_id, recurring_expense_id, recurrence_key).
 */
export function recurringOccurrenceDates(
  template: RecurringExpense,
  year: number,
  month: number,
): string[] {
  const monthStart = makeISODate(year, month, 1)
  const monthEnd = makeISODate(year, month, daysInMonth(year, month))
  const dates: string[] = []

  if (template.frequency === 'weekly' || template.frequency === 'biweekly') {
    const step = template.frequency === 'weekly' ? 7 : 14
    let cursor = template.startDate
    while (cursor <= monthEnd) {
      if (
        cursor >= monthStart &&
        (!template.endDate || cursor <= template.endDate)
      ) {
        dates.push(cursor)
      }
      cursor = addDaysISO(cursor, step)
    }
  } else {
    const isYearly = template.frequency === 'yearly'
    const startMonth = Number(template.startDate.slice(5, 7))
    if (!isYearly || startMonth === month) {
      const day = Math.min(template.dueDay, daysInMonth(year, month))
      const dueDate = makeISODate(year, month, day)
      if (dueDate >= template.startDate && (!template.endDate || dueDate <= template.endDate)) {
        dates.push(dueDate)
      }
    }
  }

  return [...new Set(dates)].sort()
}

export function upcomingPendingExpenses(
  transactions: readonly Transaction[],
  period: Period,
): Transaction[] {
  return filterByPeriod(transactions, period)
    .filter((transaction) => transaction.type === 'expense' && transaction.status === 'pending')
    .sort((a, b) => a.date.localeCompare(b.date))
}

/* ------------------------------------------------------------------ */
/* Comparaciones                                                       */
/* ------------------------------------------------------------------ */

export function percentageChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null
  return ((current - previous) / Math.abs(previous)) * 100
}

export function previousPeriod(period: Period): Period {
  return addMonthsToPeriod(period, -1)
}
