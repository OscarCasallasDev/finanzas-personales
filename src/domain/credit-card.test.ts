import { describe, expect, it } from 'vitest'
import {
  aggregateCardCycles,
  buildAmortizationSchedule,
  buildCardScheduleRows,
  buildCardSummary,
  buildFixedPrincipalSchedule,
  cardOutstanding,
  cardPeriodReserve,
  computeDueDate,
  roundToPeso,
  simulateCardScenarios,
} from './credit-card'
import type {
  CardInterestRate,
  CardInstallmentActual,
  CardPayment,
  CardPurchase,
  CreditCard,
} from '@/types/domain'

const COP = (value: number) => value * 100

function makeCard(overrides: Partial<CreditCard> = {}): CreditCard {
  return {
    id: 'card-1',
    name: 'BBVA Mastercard Gold',
    issuer: 'BBVA',
    brand: 'Mastercard',
    lastFour: null,
    statementDay: 30,
    paymentDueDay: 15,
    statementConfirmed: false,
    paymentDueConfirmed: false,
    previousStatementDate: null,
    previousPaymentDueDate: null,
    isActive: true,
    createdAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  }
}

function makeRate(overrides: Partial<CardInterestRate> = {}): CardInterestRate {
  return {
    id: 'rate-1',
    cardId: 'card-1',
    monthlyRate: 2.16,
    annualEffectiveRate: 29.24,
    effectiveFrom: '2026-11-01',
    source: 'BBVA Mastercard Gold · configuración inicial',
    isConfirmed: true,
    ...overrides,
  }
}

function makePurchase(overrides: Partial<CardPurchase> = {}): CardPurchase {
  return {
    id: crypto.randomUUID(),
    cardId: 'card-1',
    name: 'Compra',
    capitalCents: COP(100_000),
    installments: 1,
    purchaseDate: null,
    firstStatementDate: null,
    bankInstallmentAmountCents: null,
    interestRateId: 'rate-1',
    notes: null,
    isCancelled: false,
    ...overrides,
  }
}

function makeActual(overrides: Partial<CardInstallmentActual> = {}): CardInstallmentActual {
  return {
    id: crypto.randomUUID(),
    purchaseId: 'purchase-1',
    installmentNumber: 1,
    statementDate: null,
    dueDate: null,
    principalCents: COP(100_000),
    interestCents: 0,
    totalCents: COP(100_000),
    paidDate: null,
    note: null,
    ...overrides,
  }
}

function makePayment(overrides: Partial<CardPayment> = {}): CardPayment {
  return {
    id: crypto.randomUUID(),
    cardId: 'card-1',
    amountCents: COP(100_000),
    principalCents: COP(100_000),
    interestCents: 0,
    date: '2026-12-20',
    accountId: 'account-1',
    transactionId: 'tx-1',
    note: null,
    createdAt: '2026-12-20T00:00:00.000Z',
    ...overrides,
  }
}

const seededPurchases = [
  makePurchase({ id: 'p-boletas', name: 'Boletas', capitalCents: COP(776_500), installments: 6 }),
  makePurchase({
    id: 'p-capilla',
    name: 'Comida La Capilla',
    capitalCents: COP(253_000),
    installments: 5,
  }),
  makePurchase({ id: 'p-gasolina', name: 'Gasolina', capitalCents: COP(47_656), installments: 4 }),
]

describe('Amortización de tarjeta', () => {
  it('redondea al peso colombiano', () => {
    expect(roundToPeso(123_456)).toBe(123_500)
    expect(roundToPeso(123_449)).toBe(123_400)
  })

  it('amortiza sin intereses en cuotas iguales', () => {
    const rows = buildAmortizationSchedule(COP(100_000), 4, 0)
    expect(rows).toHaveLength(4)
    expect(rows.every((row) => row.paymentCents === COP(25_000))).toBe(true)
    expect(rows.reduce((total, row) => total + row.principalCents, 0)).toBe(COP(100_000))
    expect(rows.at(-1)?.balanceCents).toBe(0)
  })

  it('amortiza con interés y conserva el capital exacto', () => {
    const rows = buildAmortizationSchedule(COP(776_500), 6, 2.1)
    expect(rows).toHaveLength(6)
    expect(rows.reduce((total, row) => total + row.principalCents, 0)).toBe(COP(776_500))
    expect(rows.reduce((total, row) => total + row.interestCents, 0)).toBeGreaterThan(0)
    expect(rows[0]?.paymentCents).toBeGreaterThan(COP(129_417))
    expect(rows[0]?.paymentCents).toBeLessThan(COP(140_000))
    expect(rows.at(-1)?.balanceCents).toBe(0)
  })

  it('proyecta con capital fijo e interés sobre saldo pendiente', () => {
    const rows = buildFixedPrincipalSchedule(COP(776_500), 6, 2.16)
    expect(rows).toHaveLength(6)
    expect(rows.reduce((total, row) => total + row.principalCents, 0)).toBe(COP(776_500))
    expect(rows[0]?.principalCents).toBe(COP(129_417))
    expect(rows[5]?.principalCents).toBe(COP(129_415))
    expect(rows.at(-1)?.balanceCents).toBe(0)
  })

  it('reproduce la proyección de seis meses de BBVA (estimación matemática)', () => {
    const rows = buildCardScheduleRows({
      card: makeCard({ paymentDueDay: null }),
      purchases: seededPurchases,
      rates: [makeRate()],
      actuals: [],
    })
    const cycles = aggregateCardCycles(rows)
    expect(cycles).toHaveLength(6)
    expect(cycles.map((cycle) => cycle.estimatedTotalCents / 100)).toEqual([
      215_197, 211_052, 206_907, 202_760, 186_701, 132_210,
    ])
    const totalInterest = cycles.reduce((total, cycle) => total + cycle.estimatedInterestCents, 0)
    const totalProjected = cycles.reduce((total, cycle) => total + cycle.estimatedTotalCents, 0)
    expect(totalInterest).toBe(COP(77_671))
    expect(totalProjected).toBe(COP(1_154_827))
    expect(cycles.reduce((total, cycle) => total + cycle.estimatedPrincipalCents, 0)).toBe(
      COP(1_077_156),
    )
  })
})

describe('Fechas y datos facturados de tarjeta', () => {
  it('calcula fecha de pago después del corte', () => {
    expect(computeDueDate('2027-01-30', 15)).toBe('2027-02-15')
    expect(computeDueDate('2027-01-30', 31)).toBe('2027-01-31')
    expect(computeDueDate('2027-01-30', null)).toBeNull()
  })

  it('genera fechas de cuotas y ajusta febrero', () => {
    const purchase = makePurchase({
      id: 'p1',
      capitalCents: COP(100_000),
      installments: 3,
      firstStatementDate: '2027-01-30',
    })
    const rows = buildCardScheduleRows({
      card: makeCard(),
      purchases: [purchase],
      rates: [makeRate()],
      actuals: [],
    })
    expect(rows.map((row) => row.statementDate)).toEqual([
      '2027-01-30',
      '2027-02-28',
      '2027-03-30',
    ])
    expect(rows.map((row) => row.dueDate)).toEqual(['2027-02-15', '2027-03-15', '2027-04-15'])
  })

  it('prioriza el valor real facturado sobre la proyección', () => {
    const purchase = makePurchase({ id: 'p1', installments: 2 })
    const actual = makeActual({
      purchaseId: 'p1',
      installmentNumber: 1,
      principalCents: COP(40_000),
      interestCents: COP(5_000),
      totalCents: COP(45_000),
      paidDate: '2027-02-10',
    })
    const rows = buildCardScheduleRows({
      card: makeCard(),
      purchases: [purchase],
      rates: [makeRate()],
      actuals: [actual],
    })
    expect(rows[0]?.actualTotalCents).toBe(COP(45_000))
    expect(rows[0]?.isPaid).toBe(true)
    expect(rows[1]?.actualTotalCents).toBeNull()
  })

  it('calcula el capital pendiente sin sumar intereses al capital', () => {
    const purchases = seededPurchases
    const payments = [
      makePayment({ principalCents: COP(90_000), interestCents: COP(10_000), amountCents: COP(100_000) }),
    ]
    expect(cardOutstanding(purchases, payments)).toBe(COP(987_156))
  })

  it('reserva cuotas con vencimiento en la ventana quincenal', () => {
    const purchase = makePurchase({
      id: 'p1',
      capitalCents: COP(100_000),
      installments: 1,
      firstStatementDate: '2027-01-30',
    })
    const rows = buildCardScheduleRows({
      card: makeCard(),
      purchases: [purchase],
      rates: [makeRate()],
      actuals: [],
    })
    const midFebruary = cardPeriodReserve({
      ref: { year: 2027, month: 2, period: 'mid' },
      rows,
      payments: [],
    })
    expect(midFebruary.projectedCents).toBeGreaterThan(0)
    expect(midFebruary.reserveCents).toBe(midFebruary.projectedCents)

    const endJanuary = cardPeriodReserve({
      ref: { year: 2027, month: 1, period: 'end' },
      rows,
      payments: [],
    })
    expect(endJanuary.reserveCents).toBe(0)

    const withPayment = cardPeriodReserve({
      ref: { year: 2027, month: 2, period: 'mid' },
      rows,
      payments: [makePayment({ amountCents: COP(50_000), principalCents: COP(50_000), date: '2027-02-15' })],
    })
    expect(withPayment.reserveCents).toBe(midFebruary.reserveCents - COP(50_000))
  })
})

describe('Resumen y estrategias de pago', () => {
  it('calcula resumen, progreso y próxima cuota', () => {
    const summary = buildCardSummary({
      card: makeCard({ paymentDueDay: null }),
      purchases: seededPurchases,
      rates: [makeRate()],
      actuals: [],
      payments: [makePayment({ principalCents: COP(100_000), amountCents: COP(110_000), interestCents: COP(10_000) })],
      today: '2027-01-01',
    })
    expect(summary.totalCapitalCents).toBe(COP(1_077_156))
    expect(summary.outstandingCents).toBe(COP(977_156))
    expect(summary.paidPrincipalCents).toBe(COP(100_000))
    expect(summary.progressPct).toBeCloseTo(9.28, 1)
    expect(summary.estimatedInterestRemainingCents).toBeGreaterThan(0)
    expect(summary.nextCycle).toBe(2)
  })

  it('los abonos adicionales reducen intereses y plazo', () => {
    const scenarios = simulateCardScenarios({
      purchases: seededPurchases,
      rates: [makeRate()],
      payments: [],
      extraMonthlyCents: COP(50_000),
      targetPurchaseId: 'p-capilla',
    })
    expect(scenarios).toHaveLength(4)
    const [base, extra, target, distribute] = scenarios
    expect(base?.completed).toBe(true)
    expect(base?.months).toBeGreaterThanOrEqual(extra?.months ?? 0)
    expect(extra?.totalInterestCents).toBeLessThan(base?.totalInterestCents ?? 0)
    expect(target?.totalInterestCents).toBeLessThanOrEqual(base?.totalInterestCents ?? 0)
    expect(distribute?.totalInterestCents).toBeLessThanOrEqual(base?.totalInterestCents ?? 0)
    expect(extra?.savingsVsBaseCents).toBeGreaterThan(0)
    expect(extra?.firstMonthOutflowCents).toBeGreaterThan(base?.firstMonthOutflowCents ?? 0)
    expect(extra?.averageMonthlyCents).toBeGreaterThan(0)
  })

  it('sin abono adicional los escenarios son equivalentes', () => {
    const scenarios = simulateCardScenarios({
      purchases: seededPurchases,
      rates: [makeRate()],
      payments: [],
      extraMonthlyCents: 0,
      targetPurchaseId: null,
    })
    expect(new Set(scenarios.map((scenario) => scenario.months)).size).toBe(1)
    expect(new Set(scenarios.map((scenario) => scenario.totalInterestCents)).size).toBe(1)
  })

  it('no simula si no hay capital pendiente', () => {
    const scenarios = simulateCardScenarios({
      purchases: [makePurchase({ capitalCents: COP(100_000), installments: 1 })],
      rates: [makeRate()],
      payments: [makePayment({ principalCents: COP(100_000), amountCents: COP(100_000) })],
      extraMonthlyCents: COP(50_000),
      targetPurchaseId: null,
    })
    expect(scenarios).toHaveLength(0)
  })
})
