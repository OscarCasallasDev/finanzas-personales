import { describe, expect, it } from 'vitest'
import {
  categoryBreakdown,
  computeAccountBalance,
  summarizePeriod,
  summarizeTransactions,
} from './financial'
import type { Account, Category, Transaction } from '@/types/domain'

const COP = (value: number) => value * 100

const account: Account = {
  id: 'a',
  name: 'Efectivo',
  type: 'cash',
  initialBalanceCents: 0,
  initialBalanceDate: '2026-01-01',
  isActive: true,
  createdAt: '2026-01-01T00:00:00.000Z',
}

function tx(overrides: Partial<Transaction>): Transaction {
  return {
    id: crypto.randomUUID(),
    type: 'income',
    status: 'settled',
    name: 'Movimiento',
    amountCents: 0,
    date: '2026-12-10',
    accountId: 'a',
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
    createdAt: '2026-12-10T00:00:00.000Z',
    ...overrides,
  }
}

const categories: Category[] = [
  { id: 'salary', name: 'Salario', kind: 'income', bucket: null, color: '#34d399', isDefault: true, isActive: true, systemKey: 'salary' },
  { id: 'other', name: 'Otros ingresos', kind: 'income', bucket: null, color: '#60a5fa', isDefault: true, isActive: true, systemKey: 'other_income' },
  { id: 'loan', name: 'Préstamo recibido', kind: 'income', bucket: null, color: '#94a3b8', isDefault: false, isActive: true, systemKey: 'loan_income' },
]

describe('Préstamos recibidos', () => {
  it('no cuentan como ingreso ganado ni como balance del período', () => {
    const transactions = [
      tx({ type: 'income', amountCents: COP(100_000), categoryId: 'salary' }),
      tx({ type: 'income', amountCents: COP(500_000), categoryId: 'loan', isLoanIncome: true }),
      tx({
        type: 'expense',
        amountCents: COP(50_000),
        categoryId: 'other',
        expenseKind: 'variable',
      }),
    ]
    const summary = summarizeTransactions(transactions)
    expect(summary.incomeCents).toBe(COP(100_000))
    expect(summary.loanIncomeCents).toBe(COP(500_000))
    expect(summary.balanceCents).toBe(COP(50_000))

    const period = summarizePeriod(transactions, [], { year: 2026, month: 12 })
    expect(period.incomeCents).toBe(COP(100_000))
    expect(period.loanIncomeCents).toBe(COP(500_000))
  })

  it('el dinero del préstamo sí entra al saldo de la cuenta', () => {
    const transactions = [
      tx({ type: 'income', amountCents: COP(500_000), categoryId: 'loan', isLoanIncome: true }),
    ]
    expect(computeAccountBalance(account, transactions)).toBe(COP(500_000))
  })

  it('excluye los préstamos de la distribución de ingresos por categoría', () => {
    const transactions = [
      tx({ type: 'income', amountCents: COP(100_000), categoryId: 'salary' }),
      tx({ type: 'income', amountCents: COP(500_000), categoryId: 'loan', isLoanIncome: true }),
    ]
    const breakdown = categoryBreakdown(transactions, categories, 'income')
    expect(breakdown).toHaveLength(1)
    expect(breakdown[0]?.categoryId).toBe('salary')
    expect(breakdown[0]?.amountCents).toBe(COP(100_000))
  })
})
