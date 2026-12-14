import { describe, expect, it } from 'vitest'
import {
  buildPeriodBudgetRows,
  currentPayPeriod,
  expectedIncomeForPeriod,
  expectedMonthlyIncome,
  isDateInPayPeriodWindow,
  obligationState,
  payPeriodLabel,
  payPeriodPayDate,
  payPeriodWindow,
  payPeriodsForMonth,
  personalDebtReserveForPeriod,
  previousPayPeriod,
  nextPayPeriod,
  resolvePayPeriod,
  summarizeMonth,
  summarizePayPeriod,
  transactionPayPeriod,
} from './pay-periods'
import type {
  Budget,
  BudgetAllocation,
  Category,
  Debt,
  DebtPayment,
  IncomeSchedule,
  SavingsContribution,
  Transaction,
} from '@/types/domain'

const COP = (value: number) => value * 100

function makeTransaction(
  overrides: Partial<Transaction> & Pick<Transaction, 'type' | 'amountCents' | 'date'>,
): Transaction {
  return {
    id: crypto.randomUUID(),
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
    createdAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  }
}

function makeSchedule(overrides: Partial<IncomeSchedule> = {}): IncomeSchedule {
  return {
    id: crypto.randomUUID(),
    name: 'Salario',
    amountCents: COP(500_000),
    dayRule: 'day_15',
    categoryId: 'salary',
    accountId: 'account-1',
    isActive: true,
    startDate: '2026-01-01',
    endDate: null,
    ...overrides,
  }
}

function makeContribution(overrides: Partial<SavingsContribution> = {}): SavingsContribution {
  return {
    id: crypto.randomUUID(),
    goalId: 'goal-1',
    amountCents: COP(100_000),
    date: '2026-12-20',
    isTransfer: false,
    accountId: null,
    transactionId: null,
    note: null,
    createdAt: '2026-12-20T00:00:00.000Z',
    ...overrides,
  }
}

function makeCategory(id: string, name: string): Category {
  return {
    id,
    name,
    kind: 'expense',
    bucket: 'needs',
    color: '#34e0a1',
    isDefault: true,
    isActive: true,
    systemKey: null,
  }
}

function makeBudget(id: string, categoryId: string, amountCents: number): Budget {
  return { id, year: 2026, month: 12, categoryId, amountCents }
}

function makeAllocation(budgetId: string, period: 'mid' | 'end', amountCents: number): BudgetAllocation {
  return { id: crypto.randomUUID(), budgetId, period, amountCents }
}

describe('Ventanas quincenales', () => {
  it('calcula el día de pago y la ventana de obligaciones', () => {
    const mid = { year: 2026, month: 12, period: 'mid' as const }
    expect(payPeriodPayDate(mid)).toBe('2026-12-15')
    expect(payPeriodWindow(mid)).toEqual({ start: '2026-12-15', end: '2026-12-31' })

    const end = { year: 2026, month: 12, period: 'end' as const }
    expect(payPeriodPayDate(end)).toBe('2026-12-31')
    expect(payPeriodWindow(end)).toEqual({ start: '2027-01-01', end: '2027-01-14' })
    expect(payPeriodLabel(end)).toContain('cubre')
  })

  it('soporta meses de 28, 29, 30 y 31 días', () => {
    expect(payPeriodPayDate({ year: 2027, month: 2, period: 'end' })).toBe('2027-02-28')
    expect(payPeriodWindow({ year: 2027, month: 2, period: 'mid' })).toEqual({
      start: '2027-02-15',
      end: '2027-02-28',
    })
    expect(payPeriodPayDate({ year: 2028, month: 2, period: 'end' })).toBe('2028-02-29')
    expect(payPeriodWindow({ year: 2028, month: 2, period: 'mid' })).toEqual({
      start: '2028-02-15',
      end: '2028-02-29',
    })
    expect(payPeriodPayDate({ year: 2027, month: 4, period: 'end' })).toBe('2027-04-30')
    expect(payPeriodPayDate({ year: 2027, month: 5, period: 'end' })).toBe('2027-05-31')
  })

  it('determina la quincena actual correctamente', () => {
    expect(currentPayPeriod('2026-12-13')).toEqual({ year: 2026, month: 11, period: 'end' })
    expect(currentPayPeriod('2026-12-14')).toEqual({ year: 2026, month: 11, period: 'end' })
    expect(currentPayPeriod('2026-12-15')).toEqual({ year: 2026, month: 12, period: 'mid' })
    expect(currentPayPeriod('2026-12-30')).toEqual({ year: 2026, month: 12, period: 'mid' })
    expect(currentPayPeriod('2026-12-31')).toEqual({ year: 2026, month: 12, period: 'end' })
    expect(currentPayPeriod('2027-01-01')).toEqual({ year: 2026, month: 12, period: 'end' })
  })

  it('navega entre quincenas y meses', () => {
    const mid = { year: 2027, month: 1, period: 'mid' as const }
    const end = { year: 2027, month: 1, period: 'end' as const }
    expect(nextPayPeriod(mid)).toEqual(end)
    expect(previousPayPeriod(mid)).toEqual({ year: 2026, month: 12, period: 'end' })
    expect(nextPayPeriod(end)).toEqual({ year: 2027, month: 2, period: 'mid' })
    expect(previousPayPeriod(end)).toEqual(mid)
    expect(payPeriodsForMonth(2027, 1)).toEqual([mid, end])
  })

  it('asigna fechas a la quincena por defecto, con corrección para fin de mes', () => {
    expect(resolvePayPeriod('2026-12-05', { kind: 'expense' })).toEqual({
      year: 2026,
      month: 11,
      period: 'end',
    })
    expect(resolvePayPeriod('2026-12-20', { kind: 'expense' })).toEqual({
      year: 2026,
      month: 12,
      period: 'mid',
    })
    expect(resolvePayPeriod('2026-12-31', { kind: 'income' })).toEqual({
      year: 2026,
      month: 12,
      period: 'end',
    })
    expect(resolvePayPeriod('2026-12-31', { kind: 'expense' })).toEqual({
      year: 2026,
      month: 12,
      period: 'mid',
    })
    expect(
      resolvePayPeriod('2026-12-28', { kind: 'expense', period: 'end', periodMonth: '2026-11-01' }),
    ).toEqual({ year: 2026, month: 11, period: 'end' })
  })

  it('usa la asignación explícita de la transacción y excluye transferencias', () => {
    const expense = makeTransaction({
      type: 'expense',
      amountCents: COP(10_000),
      date: '2026-12-28',
      payPeriod: 'end',
      periodMonth: '2026-11-01',
    })
    expect(transactionPayPeriod(expense)).toEqual({ year: 2026, month: 11, period: 'end' })
    const transfer = makeTransaction({
      type: 'transfer',
      amountCents: COP(10_000),
      date: '2026-12-20',
      transferAccountId: 'account-2',
    })
    expect(transactionPayPeriod(transfer)).toBeNull()
  })

  it('valida ventanas y estados de obligaciones', () => {
    expect(isDateInPayPeriodWindow('2027-01-14', { year: 2026, month: 12, period: 'end' })).toBe(true)
    expect(isDateInPayPeriodWindow('2027-01-15', { year: 2026, month: 12, period: 'end' })).toBe(false)
    expect(
      obligationState(
        makeTransaction({
          type: 'expense',
          amountCents: COP(10_000),
          date: '2026-12-10',
          dueDate: '2026-12-20',
          expenseKind: 'fixed',
          status: 'pending',
        }),
        '2026-12-13',
      ),
    ).toBe('pending')
    expect(
      obligationState(
        makeTransaction({
          type: 'expense',
          amountCents: COP(10_000),
          date: '2026-12-10',
          dueDate: '2026-12-15',
          expenseKind: 'fixed',
          status: 'pending',
        }),
        '2026-12-13',
      ),
    ).toBe('due_soon')
    expect(
      obligationState(
        makeTransaction({
          type: 'expense',
          amountCents: COP(10_000),
          date: '2026-12-01',
          dueDate: '2026-12-05',
          expenseKind: 'fixed',
          status: 'pending',
        }),
        '2026-12-13',
      ),
    ).toBe('overdue')
    expect(
      obligationState(
        makeTransaction({
          type: 'expense',
          amountCents: COP(10_000),
          date: '2026-12-01',
          dueDate: '2026-12-05',
          expenseKind: 'fixed',
          status: 'settled',
        }),
        '2026-12-13',
      ),
    ).toBe('paid')
  })
})

describe('Ingresos planificados', () => {
  it('calcula el ingreso esperado de cada quincena y del mes', () => {
    const schedules = [
      makeSchedule({ amountCents: COP(500_000), dayRule: 'day_15' }),
      makeSchedule({ id: 'end', name: 'Fin de mes', amountCents: COP(500_000), dayRule: 'last_day' }),
    ]
    const mid = { year: 2026, month: 12, period: 'mid' as const }
    const end = { year: 2026, month: 12, period: 'end' as const }
    expect(expectedIncomeForPeriod(schedules, mid)).toBe(COP(500_000))
    expect(expectedIncomeForPeriod(schedules, end)).toBe(COP(500_000))
    expect(expectedMonthlyIncome(schedules, { year: 2026, month: 12 })).toBe(COP(1_000_000))
  })

  it('no cuenta un ingreso esperado si aún no se ha recibido', () => {
    const schedules = [makeSchedule({ dayRule: 'day_15' })]
    const summary = summarizePayPeriod({
      ref: { year: 2026, month: 12, period: 'mid' },
      transactions: [],
      contributions: [],
      schedules,
    })
    expect(summary.incomeReceivedCents).toBe(0)
    expect(summary.expectedIncomeCents).toBe(COP(500_000))
  })
})

describe('Disponibilidad quincenal', () => {
  const ref = { year: 2026, month: 12, period: 'mid' as const }

  it('descuenta gastos, obligaciones, ahorro, tarjeta y deudas sin duplicar', () => {
    const transactions = [
      makeTransaction({
        type: 'income',
        amountCents: COP(500_000),
        date: '2026-12-15',
        status: 'settled',
      }),
      makeTransaction({
        type: 'expense',
        amountCents: COP(100_000),
        date: '2026-12-20',
        categoryId: 'food',
        expenseKind: 'variable',
        status: 'settled',
      }),
      makeTransaction({
        type: 'expense',
        amountCents: COP(50_000),
        date: '2026-12-28',
        categoryId: 'services',
        expenseKind: 'fixed',
        status: 'pending',
        dueDate: '2026-12-28',
        expectedAmountCents: COP(50_000),
      }),
      makeTransaction({
        type: 'transfer',
        amountCents: COP(80_000),
        date: '2026-12-21',
        transferAccountId: 'account-2',
      }),
    ]
    const contributions = [makeContribution({ amountCents: COP(30_000), date: '2026-12-22' })]
    const summary = summarizePayPeriod({
      ref,
      transactions,
      contributions,
      schedules: [makeSchedule()],
      cardReserveCents: COP(20_000),
      debtsDueCents: COP(10_000),
    })

    expect(summary.incomeReceivedCents).toBe(COP(500_000))
    expect(summary.expensePaidCents).toBe(COP(100_000))
    expect(summary.pendingObligationsCents).toBe(COP(50_000))
    expect(summary.committedCents).toBe(COP(80_000))
    expect(summary.reservedCents).toBe(COP(110_000))
    expect(summary.availableCents).toBe(COP(290_000))
    expect(summary.savingsRatePct).toBeCloseTo(6, 0)
  })

  it('usa el override del plan y calcula el disponible esperado', () => {
    const summary = summarizePayPeriod({
      ref,
      transactions: [],
      contributions: [],
      schedules: [makeSchedule()],
      plan: {
        id: 'plan',
        periodMonth: '2026-12-01',
        period: 'mid',
        expectedIncomeOverrideCents: COP(450_000),
        plannedSavingsCents: COP(50_000),
        notes: null,
      },
    })
    expect(summary.expectedIncomeCents).toBe(COP(450_000))
    expect(summary.plannedSavingsCents).toBe(COP(50_000))
    expect(summary.expectedAvailableCents).toBe(COP(450_000))
  })

  it('suma las dos quincenas del mes', () => {
    const transactions = [
      makeTransaction({
        type: 'income',
        amountCents: COP(500_000),
        date: '2026-12-15',
      }),
      makeTransaction({
        type: 'income',
        amountCents: COP(500_000),
        date: '2026-12-31',
      }),
      makeTransaction({
        type: 'expense',
        amountCents: COP(50_000),
        date: '2026-12-05',
        categoryId: 'food',
        expenseKind: 'variable',
      }),
    ]
    const summary = summarizeMonth({
      year: 2026,
      month: 12,
      transactions,
      contributions: [],
      schedules: [
        makeSchedule(),
        makeSchedule({ id: 'end', dayRule: 'last_day' }),
      ],
    })
    // El gasto del 5 de diciembre pertenece al fin de mes de noviembre.
    expect(summary.incomeReceivedCents).toBe(COP(1_000_000))
    expect(summary.expensePaidCents).toBe(0)
    expect(summary.periods).toHaveLength(2)
  })
})

describe('Presupuestos por quincena', () => {
  it('combina presupuesto mensual, asignación y gasto real', () => {
    const budgets = [makeBudget('b1', 'food', COP(400_000)), makeBudget('b2', 'transport', COP(200_000))]
    const allocations = [makeAllocation('b1', 'mid', COP(250_000)), makeAllocation('b2', 'mid', COP(100_000))]
    const transactions = [
      makeTransaction({
        type: 'expense',
        amountCents: COP(200_000),
        date: '2026-12-20',
        categoryId: 'food',
        expenseKind: 'variable',
      }),
      makeTransaction({
        type: 'expense',
        amountCents: COP(50_000),
        date: '2026-12-05',
        categoryId: 'food',
        expenseKind: 'variable',
      }),
    ]
    const rows = buildPeriodBudgetRows({
      ref: { year: 2026, month: 12, period: 'mid' },
      budgets,
      allocations,
      transactions,
      categories: [makeCategory('food', 'Alimentación'), makeCategory('transport', 'Transporte')],
    })
    const food = rows.find((row) => row.categoryId === 'food')
    expect(food?.monthlyBudgetCents).toBe(COP(400_000))
    expect(food?.allocatedCents).toBe(COP(250_000))
    expect(food?.spentCents).toBe(COP(200_000))
    expect(food?.remainingCents).toBe(COP(50_000))
    expect(food?.usedPct).toBeCloseTo(80, 5)
    expect(food?.level).toBe('warning')
  })
})

describe('Deudas personales y reserva quincenal', () => {
  it('reserva el saldo de deudas cuyo vencimiento cae en la ventana', () => {
    const debts: Debt[] = [
      {
        id: 'debt-1',
        name: 'Persona J',
        creditor: 'Persona J',
        initialAmountCents: COP(200_000),
        date: '2026-12-01',
        dueDate: '2026-12-20',
        installmentCount: null,
        installmentAmountCents: null,
        description: null,
        priority: 'high',
        createdAt: '2026-12-01T00:00:00.000Z',
      },
      {
        id: 'debt-2',
        name: 'Mamá',
        creditor: 'Mamá',
        initialAmountCents: COP(50_000),
        date: '2026-12-01',
        dueDate: '2027-01-20',
        installmentCount: null,
        installmentAmountCents: null,
        description: null,
        priority: 'normal',
        createdAt: '2026-12-01T00:00:00.000Z',
      },
    ]
    const payments: DebtPayment[] = [
      {
        id: 'p1',
        debtId: 'debt-1',
        amountCents: COP(50_000),
        date: '2026-12-10',
        accountId: 'account-1',
        transactionId: 'tx-1',
        note: null,
        createdAt: '2026-12-10T00:00:00.000Z',
      },
    ]
    expect(
      personalDebtReserveForPeriod(debts, payments, {
        year: 2026,
        month: 12,
        period: 'mid',
      }),
    ).toBe(COP(150_000))
    expect(
      personalDebtReserveForPeriod(debts, payments, {
        year: 2027,
        month: 1,
        period: 'mid',
      }),
    ).toBe(COP(50_000))
  })
})
