import { describe, expect, it } from 'vitest'
import {
  buildReserveProgress,
  computeGlobalAvailability,
  reserveAllocationsForPeriod,
} from './reserves'
import type {
  Account,
  ReserveAllocation,
  ReserveTarget,
  SavingsContribution,
  Transaction,
} from '@/types/domain'

const COP = (value: number) => value * 100

const account: Account = {
  id: 'acc',
  name: 'Efectivo',
  type: 'cash',
  initialBalanceCents: 0,
  initialBalanceDate: '2026-01-01',
  isActive: true,
  createdAt: '2026-01-01T00:00:00.000Z',
}

function target(overrides: Partial<ReserveTarget> & Pick<ReserveTarget, 'id'>): ReserveTarget {
  return {
    name: 'Pago tarjeta',
    targetAmountCents: COP(200_000),
    dueDate: '2027-01-15',
    kind: 'other',
    linkedId: null,
    notes: null,
    isActive: true,
    ...overrides,
  }
}

function allocation(
  overrides: Partial<ReserveAllocation> & Pick<ReserveAllocation, 'targetId' | 'amountCents'>,
): ReserveAllocation {
  return {
    id: crypto.randomUUID(),
    periodMonth: '2026-12-01',
    period: 'mid',
    ...overrides,
  }
}

function tx(overrides: Partial<Transaction>): Transaction {
  return {
    id: crypto.randomUUID(),
    type: 'expense',
    status: 'settled',
    name: 'Movimiento',
    amountCents: 0,
    date: '2026-12-10',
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
    createdAt: '2026-12-10T00:00:00.000Z',
    ...overrides,
  }
}

function contribution(amountCents: number, date: string): SavingsContribution {
  return {
    id: crypto.randomUUID(),
    goalId: 'goal',
    amountCents,
    date,
    isTransfer: false,
    accountId: null,
    transactionId: null,
    note: null,
    createdAt: `${date}T00:00:00.000Z`,
  }
}

describe('Reservas para pagos futuros', () => {
  it('suma las asignaciones por quincena y calcula el faltante', () => {
    const targets = [target({ id: 't1' })]
    const allocations = [
      allocation({ targetId: 't1', amountCents: COP(100_000), period: 'mid' }),
      allocation({ targetId: 't1', amountCents: COP(100_000), period: 'end' }),
    ]
    const [progress] = buildReserveProgress(targets, allocations)
    expect(progress?.reservedCents).toBe(COP(200_000))
    expect(progress?.remainingCents).toBe(0)
    expect(progress?.progressPct).toBeCloseTo(100, 5)
  })

  it('muestra el faltante cuando aún no se ha reservado todo', () => {
    const [progress] = buildReserveProgress(
      [target({ id: 't1', targetAmountCents: COP(300_000) })],
      [allocation({ targetId: 't1', amountCents: COP(100_000) })],
    )
    expect(progress?.remainingCents).toBe(COP(200_000))
    expect(progress?.progressPct).toBeCloseTo(33.33, 1)
  })

  it('filtra las reservas por quincena y por objetivo activo', () => {
    const targets = [
      target({ id: 'active' }),
      target({ id: 'archived', isActive: false }),
    ]
    const allocations = [
      allocation({ targetId: 'active', amountCents: COP(100_000), period: 'mid' }),
      allocation({ targetId: 'active', amountCents: COP(100_000), period: 'end' }),
      allocation({ targetId: 'archived', amountCents: COP(50_000), period: 'mid' }),
    ]
    expect(
      reserveAllocationsForPeriod(targets, allocations, {
        year: 2026,
        month: 12,
        period: 'mid',
      }),
    ).toBe(COP(100_000))
    expect(
      reserveAllocationsForPeriod(targets, allocations, {
        year: 2026,
        month: 12,
        period: 'end',
      }),
    ).toBe(COP(100_000))
  })
})

describe('Disponible global', () => {
  it('descuenta gastos pendientes, objetivos, próxima cuota y ahorro sin restar pagados', () => {
    const transactions = [
      tx({ type: 'income', amountCents: COP(1_000_000), categoryId: 'salary' }),
      tx({ type: 'expense', status: 'settled', amountCents: COP(100_000) }),
      tx({ type: 'expense', status: 'pending', amountCents: COP(50_000), dueDate: '2026-12-28' }),
    ]
    const result = computeGlobalAvailability({
      accounts: [account],
      transactions,
      contributions: [contribution(COP(20_000), '2026-12-12')],
      reserveTargets: [
        target({ id: 't1', targetAmountCents: COP(200_000) }),
        target({ id: 't2', targetAmountCents: COP(100_000), isActive: false }),
      ],
      cardFallbackCents: COP(80_000),
    })
    expect(result.realBalanceCents).toBe(COP(900_000))
    expect(result.pendingObligationsCents).toBe(COP(50_000))
    expect(result.savingsCents).toBe(COP(20_000))
    expect(result.reserveTargetsCents).toBe(COP(200_000))
    expect(result.cardFallbackCents).toBe(COP(80_000))
    expect(result.reservedCents).toBe(COP(350_000))
    expect(result.availableCents).toBe(COP(550_000))
  })

  it('puede mostrar disponible negativo cuando las reservas superan el saldo', () => {
    const result = computeGlobalAvailability({
      accounts: [account],
      transactions: [tx({ type: 'expense', status: 'pending', amountCents: COP(100_000) })],
      contributions: [],
      reserveTargets: [target({ id: 't1' })],
      cardFallbackCents: 0,
    })
    expect(result.availableCents).toBe(-COP(300_000))
  })
})
