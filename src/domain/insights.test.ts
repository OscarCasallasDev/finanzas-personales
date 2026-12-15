import { describe, expect, it } from 'vitest'
import { buildExpenseGroupStats, expenseGroupForCategoryName } from './insights'
import type { Category, Transaction } from '@/types/domain'

const COP = (value: number) => value * 100

function category(id: string, name: string, kind: Category['kind']): Category {
  return {
    id,
    name,
    kind,
    bucket: kind === 'expense' ? 'needs' : null,
    color: '#64748b',
    isDefault: false,
    isActive: true,
    systemKey: null,
  }
}

function transaction(overrides: Partial<Transaction>): Transaction {
  return {
    id: crypto.randomUUID(),
    type: 'expense',
    status: 'settled',
    name: 'Movimiento',
    amountCents: COP(1_000),
    date: '2026-12-15',
    accountId: 'acc',
    transferAccountId: null,
    categoryId: null,
    expenseKind: 'variable',
    description: null,
    recurringExpenseId: null,
    payPeriod: null,
    periodMonth: null,
    dueDate: null,
    expectedAmountCents: null,
    paidDate: null,
    isLoanIncome: false,
    createdAt: '2026-12-15T00:00:00.000Z',
    ...overrides,
  }
}

describe('Estadísticas por grupo de gasto', () => {
  it('clasifica categorías en los grupos solicitados', () => {
    expect(expenseGroupForCategoryName('Suscripciones')).toBe('subscriptions')
    expect(expenseGroupForCategoryName('Salud')).toBe('health')
    expect(expenseGroupForCategoryName('Alimentación')).toBe('food')
    expect(expenseGroupForCategoryName('Gasolina')).toBe('transport')
    expect(expenseGroupForCategoryName('Compras')).toBe('personal')
    expect(expenseGroupForCategoryName('Pago de deudas')).toBe('debts')
    expect(expenseGroupForCategoryName('Servicios')).toBe('other')
  })

  it('calcula suscripciones del mes, porcentaje de ingresos y comparación mensual', () => {
    const categories = [
      category('c-subs', 'Suscripciones', 'expense'),
      category('c-income', 'Salario', 'income'),
    ]
    const transactions = [
      transaction({
        type: 'income',
        categoryId: 'c-income',
        amountCents: COP(652_000),
        date: '2026-12-15',
      }),
      transaction({
        categoryId: 'c-subs',
        amountCents: COP(8_900),
        date: '2026-12-15',
      }),
      transaction({
        categoryId: 'c-subs',
        amountCents: COP(70_000),
        date: '2026-12-20',
      }),
      transaction({
        categoryId: 'c-subs',
        amountCents: COP(10_000),
        date: '2026-11-20',
      }),
      // Reserva/préstamo o transferencia no cuentan como gasto real.
      transaction({ type: 'transfer', categoryId: null, amountCents: COP(50_000) }),
      transaction({
        type: 'expense',
        status: 'pending',
        categoryId: 'c-subs',
        amountCents: COP(99_000),
        date: '2026-12-16',
      }),
    ]

    const result = buildExpenseGroupStats({
      year: 2026,
      month: 12,
      transactions,
      categories,
    })
    const subscriptions = result.groups.find((group) => group.key === 'subscriptions')

    expect(result.incomeCents).toBe(COP(652_000))
    expect(subscriptions?.amountCents).toBe(COP(78_900))
    expect(subscriptions?.shareOfIncomePct).toBeCloseTo(12.1, 1)
    expect(subscriptions?.previousMonthCents).toBe(COP(10_000))
    expect(subscriptions?.changePct).toBeCloseTo(689, 0)
    expect(subscriptions?.midCents).toBe(COP(78_900))
    expect(subscriptions?.endCents).toBe(0)
  })
})
