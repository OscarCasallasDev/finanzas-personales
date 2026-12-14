import { describe, expect, it } from 'vitest'
import {
  budgetLevel,
  bucketSpending,
  buildBudgetProgress,
  buildDebtProgress,
  buildReferenceDistribution,
  buildSavingsProgress,
  categoryBreakdown,
  computeAccountBalance,
  computeAccountBalances,
  expenseKindSummary,
  filterByPeriod,
  filterByYear,
  filterTransactions,
  monthlySeries,
  netWorth,
  percentageChange,
  previousPeriod,
  recurringOccurrenceDates,
  summarizeBudgets,
  summarizeDebts,
  summarizePeriod,
  summarizeSavings,
  summarizeTransactions,
  summarizeYear,
} from '@/domain/financial'
import type {
  Account,
  Budget,
  Category,
  Debt,
  DebtPayment,
  Period,
  RecurringExpense,
  SavingsContribution,
  SavingsGoal,
  Transaction,
} from '@/types/domain'

const COP = (value: number) => value * 100

let sequence = 0
const nextId = (prefix: string) => {
  sequence += 1
  return `${prefix}-${sequence}`
}

function makeAccount(
  overrides: Partial<Account> & Pick<Account, 'id'> = { id: 'account-1' },
): Account {
  return {
    name: 'Cuenta',
    type: 'cash',
    initialBalanceCents: 0,
    initialBalanceDate: '2027-01-01',
    isActive: true,
    createdAt: '2027-01-01T00:00:00.000Z',
    ...overrides,
  }
}

function makeCategory(
  overrides: Partial<Category> & Pick<Category, 'id' | 'kind'>,
): Category {
  return {
    name: overrides.id,
    bucket: overrides.kind === 'expense' ? 'needs' : null,
    color: '#34e0a1',
    isDefault: true,
    isActive: true,
    systemKey: null,
    ...overrides,
  }
}

function makeTransaction(
  overrides: Partial<Transaction> & Pick<Transaction, 'type' | 'amountCents' | 'date'>,
): Transaction {
  return {
    id: nextId('tx'),
    status: 'settled',
    name: 'Movimiento',
    accountId: 'account-1',
    transferAccountId: null,
    categoryId: null,
    expenseKind: null,
    description: null,
    recurringExpenseId: null,
    payPeriod: null,
    periodMonth: null,
    dueDate: null,
    expectedAmountCents: null,
    paidDate: null,
    isLoanIncome: false,
    createdAt: '2027-01-01T12:00:00.000Z',
    ...overrides,
  }
}

function makeContribution(
  overrides: Partial<SavingsContribution> & Pick<SavingsContribution, 'goalId' | 'amountCents'>,
): SavingsContribution {
  return {
    id: nextId('contribution'),
    date: '2027-01-15',
    isTransfer: false,
    accountId: null,
    transactionId: null,
    note: null,
    createdAt: '2027-01-15T12:00:00.000Z',
    ...overrides,
  }
}

function makeGoal(
  overrides: Partial<SavingsGoal> & Pick<SavingsGoal, 'id' | 'targetAmountCents'>,
): SavingsGoal {
  return {
    name: 'Meta',
    description: null,
    targetDate: null,
    status: 'active',
    accountId: null,
    createdAt: '2027-01-01T00:00:00.000Z',
    ...overrides,
  }
}

function makeBudget(
  overrides: Partial<Budget> & Pick<Budget, 'id' | 'categoryId' | 'amountCents'>,
): Budget {
  return {
    year: 2027,
    month: 1,
    ...overrides,
  }
}

function makeDebt(
  overrides: Partial<Debt> & Pick<Debt, 'id' | 'initialAmountCents'>,
): Debt {
  return {
    name: 'Deuda',
    creditor: null,
    date: '2027-01-01',
    dueDate: null,
    installmentCount: null,
    installmentAmountCents: null,
    description: null,
    priority: 'normal',
    createdAt: '2027-01-01T00:00:00.000Z',
    ...overrides,
  }
}

function makePayment(
  overrides: Partial<DebtPayment> & Pick<DebtPayment, 'debtId' | 'amountCents'>,
): DebtPayment {
  return {
    id: nextId('payment'),
    date: '2027-01-20',
    accountId: 'account-1',
    transactionId: nextId('tx'),
    note: null,
    createdAt: '2027-01-20T12:00:00.000Z',
    ...overrides,
  }
}

const JANUARY: Period = { year: 2027, month: 1 }

describe('Registro de ingresos y gastos', () => {
  it('separa ingresos recibidos de esperados y gastos pagados de pendientes', () => {
    const transactions = [
      makeTransaction({ type: 'income', amountCents: COP(1_000_000), date: '2027-01-05' }),
      makeTransaction({
        type: 'income',
        amountCents: COP(500_000),
        date: '2027-01-20',
        status: 'pending',
      }),
      makeTransaction({
        type: 'expense',
        amountCents: COP(300_000),
        date: '2027-01-06',
        categoryId: 'food',
        expenseKind: 'variable',
      }),
      makeTransaction({
        type: 'expense',
        amountCents: COP(200_000),
        date: '2027-01-25',
        categoryId: 'services',
        expenseKind: 'fixed',
        status: 'pending',
      }),
      makeTransaction({
        type: 'transfer',
        amountCents: COP(150_000),
        date: '2027-01-07',
        transferAccountId: 'account-2',
      }),
    ]
    const contributions = [makeContribution({ goalId: 'goal-1', amountCents: COP(200_000) })]

    const summary = summarizePeriod(transactions, contributions, JANUARY)

    expect(summary.incomeCents).toBe(COP(1_000_000))
    expect(summary.pendingIncomeCents).toBe(COP(500_000))
    expect(summary.expenseCents).toBe(COP(300_000))
    expect(summary.pendingExpenseCents).toBe(COP(200_000))
    expect(summary.balanceCents).toBe(COP(700_000))
    expect(summary.transferCents).toBe(COP(150_000))
    expect(summary.savingsCents).toBe(COP(200_000))
    expect(summary.savingsRatePct).toBeCloseTo(20, 5)
  })

  it('un ingreso recibido confirmado se cuenta una sola vez', () => {
    const transaction = makeTransaction({
      type: 'income',
      amountCents: COP(800_000),
      date: '2027-01-10',
    })
    const totals = summarizeTransactions([transaction])
    expect(totals.incomeCents).toBe(COP(800_000))
    expect(totals.balanceCents).toBe(COP(800_000))
  })

  it('clasifica gastos fijos, variables y de deuda, separando pendientes', () => {    const transactions = [
      makeTransaction({
        type: 'expense',
        amountCents: COP(100_000),
        date: '2027-01-02',
        categoryId: 'rent',
        expenseKind: 'fixed',
      }),
      makeTransaction({
        type: 'expense',
        amountCents: COP(50_000),
        date: '2027-01-03',
        categoryId: 'food',
        expenseKind: 'variable',
      }),
      makeTransaction({
        type: 'expense',
        amountCents: COP(25_000),
        date: '2027-01-04',
        categoryId: 'debt',
        expenseKind: 'debt',
      }),
      makeTransaction({
        type: 'expense',
        amountCents: COP(10_000),
        date: '2027-01-05',
        categoryId: 'rent',
        expenseKind: 'fixed',
        status: 'pending',
      }),
      makeTransaction({
        type: 'expense',
        amountCents: COP(5_000),
        date: '2027-01-06',
        categoryId: 'food',
        expenseKind: 'variable',
        status: 'pending',
      }),
    ]

    const summary = expenseKindSummary(transactions, JANUARY)
    expect(summary.fixedCents).toBe(COP(100_000))
    expect(summary.variableCents).toBe(COP(50_000))
    expect(summary.debtCents).toBe(COP(25_000))
    expect(summary.pendingFixedCents).toBe(COP(10_000))
    expect(summary.pendingVariableCents).toBe(COP(5_000))
  })
})

describe('Cálculo de saldos', () => {
  it('reconstruye el saldo con saldo inicial, movimientos confirmados y transferencias', () => {
    const accountA = makeAccount({ id: 'a', initialBalanceCents: COP(500_000) })
    const accountB = makeAccount({ id: 'b' })
    const transactions = [
      makeTransaction({ type: 'income', amountCents: COP(1_000_000), date: '2027-01-05', accountId: 'a' }),
      makeTransaction({
        type: 'expense',
        amountCents: COP(300_000),
        date: '2027-01-06',
        accountId: 'a',
        categoryId: 'food',
        expenseKind: 'variable',
      }),
      makeTransaction({
        type: 'transfer',
        amountCents: COP(250_000),
        date: '2027-01-07',
        accountId: 'a',
        transferAccountId: 'b',
      }),
      makeTransaction({
        type: 'income',
        amountCents: COP(999_000),
        date: '2027-01-08',
        accountId: 'a',
        status: 'pending',
      }),
    ]

    expect(computeAccountBalance(accountA, transactions)).toBe(COP(950_000))
    expect(computeAccountBalance(accountB, transactions)).toBe(COP(250_000))

    const balances = computeAccountBalances([accountA, accountB], transactions)
    expect(balances.get('a')).toBe(COP(950_000))
    expect(balances.get('b')).toBe(COP(250_000))
    expect(netWorth([accountA, accountB], transactions)).toBe(COP(1_200_000))
  })

  it('una transferencia no altera el patrimonio total', () => {
    const accountA = makeAccount({ id: 'a', initialBalanceCents: COP(1_500_000) })
    const accountB = makeAccount({ id: 'b' })
    const base = [
      makeTransaction({ type: 'income', amountCents: COP(1_500_000), date: '2027-01-01', accountId: 'a' }),
    ]
    const transfer = makeTransaction({
      type: 'transfer',
      amountCents: COP(400_000),
      date: '2027-01-02',
      accountId: 'a',
      transferAccountId: 'b',
    })

    const before = computeAccountBalances([accountA, accountB], base)
    const after = computeAccountBalances([accountA, accountB], [...base, transfer])

    const netBefore = (before.get('a') ?? 0) + (before.get('b') ?? 0)
    const netAfter = (after.get('a') ?? 0) + (after.get('b') ?? 0)
    expect(netAfter).toBe(netBefore)
    expect(after.get('a')).toBe((before.get('a') ?? 0) - COP(400_000))
    expect(after.get('b')).toBe((before.get('b') ?? 0) + COP(400_000))
  })

  it('las cuentas archivadas no suman al patrimonio, pero conservan su saldo', () => {
    const active = makeAccount({ id: 'active', initialBalanceCents: COP(100_000) })
    const archived = makeAccount({
      id: 'archived',
      initialBalanceCents: COP(500_000),
      isActive: false,
    })
    const transactions: Transaction[] = []
    expect(netWorth([active, archived], transactions)).toBe(COP(100_000))
    expect(computeAccountBalance(archived, transactions)).toBe(COP(500_000))
  })

  it('las transferencias no son ingresos ni gastos del período', () => {
    const transfer = makeTransaction({
      type: 'transfer',
      amountCents: COP(300_000),
      date: '2027-01-10',
      transferAccountId: 'b',
    })
    const summary = summarizePeriod([transfer], [], JANUARY)
    expect(summary.incomeCents).toBe(0)
    expect(summary.expenseCents).toBe(0)
    expect(summary.balanceCents).toBe(0)
    expect(summary.transferCents).toBe(COP(300_000))
  })
})

describe('Filtros mensuales y consultas históricas', () => {
  const transactions = [
    makeTransaction({ type: 'income', amountCents: COP(100_000), date: '2026-12-15' }),
    makeTransaction({ type: 'income', amountCents: COP(200_000), date: '2027-01-05' }),
    makeTransaction({
      type: 'expense',
      amountCents: COP(50_000),
      date: '2027-02-10',
      categoryId: 'food',
      expenseKind: 'variable',
    }),
    makeTransaction({ type: 'income', amountCents: COP(300_000), date: '2028-01-05' }),
  ]

  it('filtra por período sin alterar las fechas originales', () => {
    const january = filterByPeriod(transactions, JANUARY)
    expect(january).toHaveLength(1)
    expect(january[0]?.date).toBe('2027-01-05')
    expect(formatDatePrefix(january[0]?.date ?? '')).toBe('2027-01')
  })

  it('consulta años históricos y futuros', () => {
    expect(filterByYear(transactions, 2026)).toHaveLength(1)
    expect(filterByYear(transactions, 2027)).toHaveLength(2)
    expect(filterByYear(transactions, 2028)).toHaveLength(1)
    expect(summarizeYear(transactions, [], 2027).incomeCents).toBe(COP(200_000))
    expect(summarizeYear(transactions, [], 2027).expenseCents).toBe(COP(50_000))
    expect(summarizeYear(transactions, [], 2026).incomeCents).toBe(COP(100_000))
  })

  it('busca por nombre y filtra por tipo, estado y categoría', () => {
    const list = [
      makeTransaction({ type: 'expense', amountCents: COP(10_000), date: '2027-01-02', categoryId: 'food', name: 'Mercado Éxito', expenseKind: 'variable' }),
      makeTransaction({ type: 'expense', amountCents: COP(20_000), date: '2027-01-03', categoryId: 'transport', name: 'Taxi', expenseKind: 'variable', status: 'pending' }),
    ]
    expect(filterTransactions(list, { search: 'mercado' })).toHaveLength(1)
    expect(filterTransactions(list, { search: 'ÉXITO' })).toHaveLength(1)
    expect(filterTransactions(list, { status: 'pending' })).toHaveLength(1)
    expect(filterTransactions(list, { categoryId: 'food' })).toHaveLength(1)
    expect(filterTransactions(list, { type: 'income' })).toHaveLength(0)
  })

  it('calcula series de 12 meses y compara con el mes anterior', () => {
    const series = monthlySeries(2027, transactions, [])
    expect(series).toHaveLength(12)
    expect(series[0]?.incomeCents).toBe(COP(200_000))
    expect(series[1]?.expenseCents).toBe(COP(50_000))
    expect(previousPeriod(JANUARY)).toEqual({ year: 2026, month: 12 })
    expect(percentageChange(200, 100)).toBeCloseTo(100, 5)
    expect(percentageChange(100, 0)).toBeNull()
  })
})

function formatDatePrefix(date: string): string {
  return date.slice(0, 7)
}

describe('Categorías', () => {
  it('agrupa solo gastos pagados y calcula participaciones', () => {
    const categories = [
      makeCategory({ id: 'food', kind: 'expense', name: 'Alimentación', color: '#f97316' }),
      makeCategory({ id: 'transport', kind: 'expense', name: 'Transporte', color: '#60a5fa' }),
      makeCategory({ id: 'salary', kind: 'income', name: 'Salario' }),
    ]
    const transactions = [
      makeTransaction({ type: 'expense', amountCents: COP(300_000), date: '2027-01-02', categoryId: 'food', expenseKind: 'variable' }),
      makeTransaction({ type: 'expense', amountCents: COP(100_000), date: '2027-01-03', categoryId: 'food', expenseKind: 'variable' }),
      makeTransaction({ type: 'expense', amountCents: COP(500_000), date: '2027-01-04', categoryId: 'transport', expenseKind: 'variable' }),
      makeTransaction({ type: 'expense', amountCents: COP(999_000), date: '2027-01-05', categoryId: 'transport', expenseKind: 'variable', status: 'pending' }),
      makeTransaction({ type: 'income', amountCents: COP(100_000), date: '2027-01-06', categoryId: 'salary' }),
    ]

    const breakdown = categoryBreakdown(transactions, categories, 'expense')
    expect(breakdown).toHaveLength(2)
    expect(breakdown[0]?.name).toBe('Transporte')
    expect(breakdown[0]?.amountCents).toBe(COP(500_000))
    expect(breakdown[0]?.sharePct).toBeCloseTo(55.555, 2)
    expect(breakdown[1]?.amountCents).toBe(COP(400_000))
    expect(breakdown.reduce((total, item) => total + item.amountCents, 0)).toBe(COP(900_000))
  })

  it('clasifica el gasto por bucket 50/30/20', () => {
    const categories = [
      makeCategory({ id: 'rent', kind: 'expense', bucket: 'needs' }),
      makeCategory({ id: 'fun', kind: 'expense', bucket: 'wants' }),
    ]
    const transactions = [
      makeTransaction({ type: 'expense', amountCents: COP(400_000), date: '2027-01-02', categoryId: 'rent', expenseKind: 'fixed' }),
      makeTransaction({ type: 'expense', amountCents: COP(100_000), date: '2027-01-03', categoryId: 'fun', expenseKind: 'variable' }),
      makeTransaction({ type: 'transfer', amountCents: COP(50_000), date: '2027-01-04', transferAccountId: 'b' }),
    ]
    const spending = bucketSpending(transactions, categories, JANUARY)
    expect(spending.needs).toBe(COP(400_000))
    expect(spending.wants).toBe(COP(100_000))
    expect(spending.unclassified).toBe(0)
  })
})

describe('Presupuestos y alertas', () => {
  it('calcula presupuesto, gastado, restante y porcentaje', () => {
    const categories = [
      makeCategory({ id: 'food', kind: 'expense', name: 'Alimentación' }),
      makeCategory({ id: 'transport', kind: 'expense', name: 'Transporte' }),
    ]
    const budgets = [
      makeBudget({ id: 'b1', categoryId: 'food', amountCents: COP(350_000) }),
      makeBudget({ id: 'b2', categoryId: 'transport', amountCents: COP(180_000) }),
    ]
    const transactions = [
      makeTransaction({ type: 'expense', amountCents: COP(280_000), date: '2027-01-05', categoryId: 'food', expenseKind: 'variable' }),
      makeTransaction({ type: 'expense', amountCents: COP(50_000), date: '2027-01-06', categoryId: 'food', expenseKind: 'variable', status: 'pending' }),
      makeTransaction({ type: 'expense', amountCents: COP(200_000), date: '2027-01-07', categoryId: 'transport', expenseKind: 'variable' }),
    ]

    const rows = buildBudgetProgress(budgets, transactions, categories, JANUARY)
    expect(rows).toHaveLength(2)

    const food = rows.find((row) => row.categoryId === 'food')
    expect(food?.spentCents).toBe(COP(280_000))
    expect(food?.remainingCents).toBe(COP(70_000))
    expect(food?.usedPct).toBeCloseTo(80, 5)
    expect(food?.level).toBe('warning')

    const transport = rows.find((row) => row.categoryId === 'transport')
    expect(transport?.usedPct).toBeCloseTo(111.111, 2)
    expect(transport?.level).toBe('exceeded')
    expect(transport?.remainingCents).toBeLessThan(0)

    const totals = summarizeBudgets(rows)
    expect(totals.budgetCents).toBe(COP(530_000))
    expect(totals.spentCents).toBe(COP(480_000))
    expect(totals.remainingCents).toBe(COP(50_000))
  })

  it('aplica los umbrales 80/100/excedido', () => {
    expect(budgetLevel(0)).toBe('ok')
    expect(budgetLevel(79.99)).toBe('ok')
    expect(budgetLevel(80)).toBe('warning')
    expect(budgetLevel(99.9)).toBe('warning')
    expect(budgetLevel(100)).toBe('reached')
    expect(budgetLevel(100.01)).toBe('exceeded')
  })

  it('calcula la distribución de referencia con porcentajes configurables', () => {
    const spending = { needs: COP(400_000), wants: COP(200_000) }
    const reference = buildReferenceDistribution(
      COP(1_000_000),
      { needsPct: 50, wantsPct: 30, savingsPct: 20 },
      spending,
      COP(100_000),
    )
    const needs = reference.find((row) => row.key === 'needs')
    const wants = reference.find((row) => row.key === 'wants')
    const savings = reference.find((row) => row.key === 'savings')

    expect(needs?.targetCents).toBe(COP(500_000))
    expect(needs?.usedPct).toBeCloseTo(80, 5)
    expect(needs?.level).toBe('warning')
    expect(wants?.usedPct).toBeCloseTo(66.666, 1)
    expect(savings?.targetCents).toBe(COP(200_000))
    expect(savings?.usedPct).toBeCloseTo(50, 5)
  })
})

describe('Gastos recurrentes', () => {
  const template = (
    overrides: Partial<RecurringExpense> & Pick<RecurringExpense, 'frequency'>,
  ): RecurringExpense => ({
    id: 'recurring-1',
    name: 'Arriendo',
    expectedAmountCents: COP(1_000_000),
    categoryId: 'rent',
    accountId: 'account-1',
    dueDay: 1,
    startDate: '2027-01-01',
    endDate: null,
    isActive: true,
    description: null,
    payPeriod: 'mid',
    ...overrides,
  })

  it('ajusta el día al último día del mes', () => {
    const monthly = template({ frequency: 'monthly', dueDay: 31 })
    expect(recurringOccurrenceDates(monthly, 2027, 2)).toEqual(['2027-02-28'])
    expect(recurringOccurrenceDates(monthly, 2027, 4)).toEqual(['2027-04-30'])
  })

  it('respeta la fecha de inicio y fin', () => {
    const monthly = template({
      frequency: 'monthly',
      dueDay: 15,
      startDate: '2027-01-20',
      endDate: '2027-03-15',
    })
    expect(recurringOccurrenceDates(monthly, 2027, 1)).toEqual([])
    expect(recurringOccurrenceDates(monthly, 2027, 2)).toEqual(['2027-02-15'])
    expect(recurringOccurrenceDates(monthly, 2027, 3)).toEqual(['2027-03-15'])
    expect(recurringOccurrenceDates(monthly, 2027, 4)).toEqual([])
  })

  it('genera ocurrencias semanales y quincenales dentro del mes', () => {
    const weekly = template({
      frequency: 'weekly',
      startDate: '2027-01-05',
      dueDay: 5,
    })
    expect(recurringOccurrenceDates(weekly, 2027, 1)).toEqual([
      '2027-01-05',
      '2027-01-12',
      '2027-01-19',
      '2027-01-26',
    ])

    const biweekly = template({
      frequency: 'biweekly',
      startDate: '2027-01-05',
      dueDay: 5,
    })
    expect(recurringOccurrenceDates(biweekly, 2027, 1)).toEqual(['2027-01-05', '2027-01-19'])
  })

  it('genera una sola ocurrencia anual en el mes de inicio', () => {
    const yearly = template({
      frequency: 'yearly',
      dueDay: 10,
      startDate: '2027-03-01',
    })
    expect(recurringOccurrenceDates(yearly, 2027, 3)).toEqual(['2027-03-10'])
    expect(recurringOccurrenceDates(yearly, 2027, 4)).toEqual([])
    expect(recurringOccurrenceDates(yearly, 2028, 3)).toEqual(['2028-03-10'])
  })

  it('es idempotente: generar dos veces produce las mismas claves', () => {
    const weekly = template({ frequency: 'weekly', startDate: '2027-01-05' })
    const first = recurringOccurrenceDates(weekly, 2027, 1)
    const second = recurringOccurrenceDates(weekly, 2027, 1)
    const keysFirst = new Set(first.map((date) => `${weekly.id}:${date}`))
    const keysSecond = new Set(second.map((date) => `${weekly.id}:${date}`))

    expect(new Set(first).size).toBe(first.length)
    expect(keysFirst.size).toBe(keysSecond.size)
    expect([...keysFirst]).toEqual([...keysSecond])
  })
})

describe('Ahorros y metas', () => {
  it('distingue aportes reservados y transferidos sin duplicar dinero', () => {
    const goal = makeGoal({
      id: 'goal-1',
      targetAmountCents: COP(1_000_000),
      accountId: 'savings',
    })
    const contributions = [
      makeContribution({ goalId: 'goal-1', amountCents: COP(200_000) }),
      makeContribution({
        goalId: 'goal-1',
        amountCents: COP(300_000),
        isTransfer: true,
        accountId: 'account-1',
        transactionId: 'tx-transfer',
      }),
    ]

    const [progress] = buildSavingsProgress([goal], contributions)
    expect(progress?.contributedCents).toBe(COP(500_000))
    expect(progress?.reservedCents).toBe(COP(200_000))
    expect(progress?.transferredCents).toBe(COP(300_000))
    expect(progress?.remainingCents).toBe(COP(500_000))
    expect(progress?.progressPct).toBeCloseTo(50, 5)

    const totals = summarizeSavings(buildSavingsProgress([goal], contributions))
    expect(totals.contributedCents).toBe(COP(500_000))
    expect(totals.activeCount).toBe(1)
  })

  it('no cuenta los aportes como ingreso', () => {
    const contributions = [makeContribution({ goalId: 'goal-1', amountCents: COP(500_000) })]
    const summary = summarizePeriod([], contributions, JANUARY)
    expect(summary.incomeCents).toBe(0)
    expect(summary.savingsCents).toBe(COP(500_000))
    expect(summary.balanceCents).toBe(0)
  })

  it('no muestra restante negativo si se supera la meta', () => {
    const goal = makeGoal({ id: 'goal-1', targetAmountCents: COP(1_000_000) })
    const contributions = [makeContribution({ goalId: 'goal-1', amountCents: COP(1_200_000) })]
    const [progress] = buildSavingsProgress([goal], contributions)
    expect(progress?.remainingCents).toBe(0)
    expect(progress?.progressPct).toBeCloseTo(120, 5)
  })

  it('la transferencia de un aporte no altera el patrimonio', () => {
    const account = makeAccount({ id: 'account-1', initialBalanceCents: COP(1_000_000) })
    const savings = makeAccount({ id: 'savings', type: 'savings' })
    const transfer = makeTransaction({
      type: 'transfer',
      amountCents: COP(300_000),
      date: '2027-01-10',
      accountId: 'account-1',
      transferAccountId: 'savings',
    })
    expect(netWorth([account, savings], [transfer])).toBe(COP(1_000_000))
  })
})

describe('Deudas y pagos', () => {
  it('calcula pagado y saldo pendiente a partir de los pagos', () => {
    const debt = makeDebt({ id: 'debt-1', initialAmountCents: COP(2_000_000) })
    const payments = [
      makePayment({ debtId: 'debt-1', amountCents: COP(500_000) }),
      makePayment({ debtId: 'debt-1', amountCents: COP(500_000) }),
    ]
    const [progress] = buildDebtProgress([debt], payments)
    expect(progress?.paidCents).toBe(COP(1_000_000))
    expect(progress?.outstandingCents).toBe(COP(1_000_000))
    expect(progress?.progressPct).toBeCloseTo(50, 5)
    expect(progress?.isPaid).toBe(false)
  })

  it('marca la deuda como pagada y evita saldo negativo', () => {
    const debt = makeDebt({ id: 'debt-1', initialAmountCents: COP(1_000_000) })
    const payments = [makePayment({ debtId: 'debt-1', amountCents: COP(1_200_000) })]
    const [progress] = buildDebtProgress([debt], payments)
    expect(progress?.outstandingCents).toBe(0)
    expect(progress?.isPaid).toBe(true)

    const totals = summarizeDebts(buildDebtProgress([debt], payments))
    expect(totals.outstandingCents).toBe(0)
    expect(totals.paidCents).toBe(COP(1_200_000))
  })

  it('el pago cuenta una vez como gasto y una vez como reducción de deuda', () => {
    const debt = makeDebt({ id: 'debt-1', initialAmountCents: COP(2_000_000) })
    const payment = makePayment({ debtId: 'debt-1', amountCents: COP(500_000) })
    const expense = makeTransaction({
      type: 'expense',
      amountCents: COP(500_000),
      date: '2027-01-20',
      categoryId: 'debt-payment',
      expenseKind: 'debt',
    })

    const expenseTotals = summarizePeriod([expense], [], JANUARY)
    const [progress] = buildDebtProgress([debt], [payment])

    expect(expenseTotals.expenseCents).toBe(COP(500_000))
    expect(progress?.outstandingCents).toBe(COP(1_500_000))
    expect(progress?.paidCents).toBe(COP(500_000))
    // El saldo pendiente no se suma al gasto del período.
    expect(expenseTotals.expenseCents).not.toBe(
      progress?.outstandingCents ?? 0,
    )
  })
})
