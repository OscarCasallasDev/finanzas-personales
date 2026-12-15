import { addMonthsToPeriod, daysInMonth, makeISODate, todayISO } from '@/lib/dates'
import { percentOf, sumCents } from '@/lib/money'
import type {
  CardCycleProjection,
  CardInstallmentActual,
  CardInterestRate,
  CardPayment,
  CardPurchase,
  CardScenario,
  CardScheduleRow,
  CardSummary,
  CreditCard,
  PayPeriodRef,
} from '@/types/domain'
import { isDateInPayPeriodWindow, isSamePayPeriod, resolvePayPeriod } from './pay-periods'

/** Redondeo monetario uniforme al peso colombiano (100 centavos). */
export function roundToPeso(cents: number): number {
  return Math.round(cents / 100) * 100
}

export type AmortizationRow = {
  number: number
  paymentCents: number
  interestCents: number
  principalCents: number
  balanceCents: number
}

/**
 * Amortización francesa de cuota fija, en centavos y redondeo al peso.
 * La última cuota ajusta el capital restante para que la suma sea exacta.
 * Es una proyección matemática; la cuota real del banco prevalece.
 */
export function buildAmortizationSchedule(
  capitalCents: number,
  installments: number,
  monthlyRatePct: number,
): AmortizationRow[] {
  const capital = Math.round(capitalCents)
  const count = Math.max(1, Math.floor(installments))
  if (capital <= 0) return []

  const rate = Math.max(0, monthlyRatePct) / 100
  const rows: AmortizationRow[] = []
  let balance = capital

  if (rate === 0) {
    const payment = roundToPeso(capital / count)
    for (let index = 1; index <= count; index += 1) {
      const principal = index === count ? balance : Math.min(payment, balance)
      const finalPayment = principal
      balance -= principal
      rows.push({
        number: index,
        paymentCents: finalPayment,
        interestCents: 0,
        principalCents: principal,
        balanceCents: Math.max(0, balance),
      })
      if (balance <= 0) break
    }
    return rows
  }

  const basePayment = roundToPeso(
    (capital * rate) / (1 - Math.pow(1 + rate, -count)),
  )

  for (let index = 1; index <= count; index += 1) {
    if (balance <= 0) break
    const interest = roundToPeso(balance * rate)
    const remainingWithInterest = balance + interest
    if (index === count || remainingWithInterest <= basePayment) {
      const principal = balance
      const payment = principal + interest
      balance = 0
      rows.push({
        number: index,
        paymentCents: payment,
        interestCents: interest,
        principalCents: principal,
        balanceCents: 0,
      })
      break
    }
    const principal = basePayment - interest
    if (principal <= 0) {
      throw new Error('La cuota estimada no cubre los intereses; revisa la tasa y el plazo.')
    }
    balance -= principal
    rows.push({
      number: index,
      paymentCents: basePayment,
      interestCents: interest,
      principalCents: principal,
      balanceCents: Math.max(0, balance),
    })
  }

  return rows
}

/**
 * Proyección con capital fijo por cuota e intereses sobre el saldo pendiente
 * (método usado para la tarjeta BBVA en Fase 4). La última cuota ajusta el
 * capital restante para que la suma sea exactamente el capital de la compra.
 */
export function buildFixedPrincipalSchedule(
  capitalCents: number,
  installments: number,
  monthlyRatePct: number,
): AmortizationRow[] {
  const capital = Math.round(capitalCents)
  const count = Math.max(1, Math.floor(installments))
  if (capital <= 0) return []

  const rate = Math.max(0, monthlyRatePct) / 100
  const rows: AmortizationRow[] = []
  let balance = capital
  const basePrincipal = roundToPeso(capital / count)

  for (let index = 1; index <= count; index += 1) {
    if (balance <= 0) break
    const interest = roundToPeso(balance * rate)
    const principal =
      index === count ? balance : Math.min(basePrincipal, balance)
    balance -= principal
    rows.push({
      number: index,
      paymentCents: principal + interest,
      interestCents: interest,
      principalCents: principal,
      balanceCents: Math.max(0, balance),
    })
  }

  return rows
}

export function resolvePurchaseRate(
  purchase: CardPurchase,
  rates: readonly CardInterestRate[],
  referenceDate?: string | null,
): CardInterestRate | null {
  if (purchase.interestRateId) {
    const linked = rates.find((rate) => rate.id === purchase.interestRateId)
    if (linked) return linked
  }
  const date = referenceDate ?? purchase.firstStatementDate ?? purchase.purchaseDate ?? todayISO()
  const eligible = rates
    .filter((rate) => rate.effectiveFrom <= date)
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))
  return eligible[0] ?? rates[rates.length - 1] ?? null
}

export function computeDueDate(
  statementDate: string,
  paymentDueDay: number | null,
): string | null {
  if (paymentDueDay === null) return null
  const year = Number(statementDate.slice(0, 4))
  const month = Number(statementDate.slice(5, 7))
  const last = daysInMonth(year, month)
  let due = makeISODate(year, month, Math.min(paymentDueDay, last))
  if (due <= statementDate) {
    const next = addMonthsToPeriod({ year, month }, 1)
    due = makeISODate(next.year, next.month, Math.min(paymentDueDay, daysInMonth(next.year, next.month)))
  }
  return due
}

function statementDateForInstallment(
  firstStatementDate: string,
  statementDay: number,
  installmentNumber: number,
): string {
  if (installmentNumber === 1) return firstStatementDate
  const startYear = Number(firstStatementDate.slice(0, 4))
  const startMonth = Number(firstStatementDate.slice(5, 7))
  const target = addMonthsToPeriod({ year: startYear, month: startMonth }, installmentNumber - 1)
  const day = Math.min(statementDay, daysInMonth(target.year, target.month))
  return makeISODate(target.year, target.month, day)
}

export function buildCardScheduleRows(args: {
  card: CreditCard
  purchases: readonly CardPurchase[]
  rates: readonly CardInterestRate[]
  actuals: readonly CardInstallmentActual[]
}): CardScheduleRow[] {
  const { card, purchases, rates, actuals } = args
  const rows: CardScheduleRow[] = []

  for (const purchase of purchases) {
    if (purchase.isCancelled) continue
    const rate = resolvePurchaseRate(purchase, rates)
    const schedule = buildFixedPrincipalSchedule(
      purchase.capitalCents,
      purchase.installments,
      rate?.monthlyRate ?? 0,
    )

    for (const installment of schedule) {
      const statementDate = purchase.firstStatementDate
        ? statementDateForInstallment(
            purchase.firstStatementDate,
            card.statementDay,
            installment.number,
          )
        : null
      const dueDate =
        statementDate && card.paymentDueDay !== null
          ? computeDueDate(statementDate, card.paymentDueDay)
          : null
      const actual = actuals.find(
        (item) =>
          item.purchaseId === purchase.id &&
          item.installmentNumber === installment.number,
      )
      rows.push({
        purchaseId: purchase.id,
        purchaseName: purchase.name,
        installmentNumber: installment.number,
        statementDate,
        dueDate,
        projectedPaymentCents: installment.paymentCents,
        projectedInterestCents: installment.interestCents,
        projectedPrincipalCents: installment.principalCents,
        balanceCents: installment.balanceCents,
        actualTotalCents: actual?.totalCents ?? null,
        actualInterestCents: actual?.interestCents ?? null,
        actualPrincipalCents: actual?.principalCents ?? null,
        isPaid: Boolean(actual?.paidDate),
      })
    }
  }

  return rows.sort((a, b) => {
    if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate)
    if (a.dueDate) return -1
    if (b.dueDate) return 1
    return a.installmentNumber - b.installmentNumber || a.purchaseName.localeCompare(b.purchaseName)
  })
}

export function aggregateCardCycles(rows: readonly CardScheduleRow[]): CardCycleProjection[] {
  const map = new Map<number, CardCycleProjection>()
  for (const row of rows) {
    const current = map.get(row.installmentNumber) ?? {
      cycle: row.installmentNumber,
      estimatedTotalCents: 0,
      estimatedInterestCents: 0,
      estimatedPrincipalCents: 0,
      actualTotalCents: 0,
      dueDate: null,
      isFullyActual: true,
    }
    current.estimatedTotalCents += row.projectedPaymentCents
    current.estimatedInterestCents += row.projectedInterestCents
    current.estimatedPrincipalCents += row.projectedPrincipalCents
    current.actualTotalCents += row.actualTotalCents ?? 0
    if (row.dueDate && (!current.dueDate || row.dueDate < current.dueDate)) {
      current.dueDate = row.dueDate
    }
    if (row.actualTotalCents === null) current.isFullyActual = false
    map.set(row.installmentNumber, current)
  }
  return [...map.values()].sort((a, b) => a.cycle - b.cycle)
}

export function cardPaidPrincipal(payments: readonly CardPayment[]): number {
  return sumCents(payments.map((payment) => payment.principalCents))
}

export function cardOutstanding(
  purchases: readonly CardPurchase[],
  payments: readonly CardPayment[],
): number {
  const capital = sumCents(
    purchases.filter((purchase) => !purchase.isCancelled).map((purchase) => purchase.capitalCents),
  )
  return Math.max(0, capital - cardPaidPrincipal(payments))
}

export function buildCardSummary(args: {
  card: CreditCard
  purchases: readonly CardPurchase[]
  rates: readonly CardInterestRate[]
  actuals: readonly CardInstallmentActual[]
  payments: readonly CardPayment[]
  today?: string
}): CardSummary {
  const { card, purchases, rates, actuals, payments, today = todayISO() } = args
  const rows = buildCardScheduleRows({ card, purchases, rates, actuals })
  const cycles = aggregateCardCycles(rows)
  const totalCapitalCents = sumCents(
    purchases.filter((purchase) => !purchase.isCancelled).map((purchase) => purchase.capitalCents),
  )
  const paidPrincipalCents = cardPaidPrincipal(payments)
  const outstandingCents = Math.max(0, totalCapitalCents - paidPrincipalCents)
  const paidInterest = sumCents(payments.map((payment) => payment.interestCents))
  const estimatedInterestRemainingCents = Math.max(
    0,
    sumCents(rows.map((row) => row.actualInterestCents ?? row.projectedInterestCents)) -
      paidInterest,
  )
  const nextByDate = cycles.find(
    (cycle) => cycle.dueDate && cycle.dueDate >= today && !cycle.isFullyActual,
  )
  const hasActuals = rows.some((row) => row.actualTotalCents !== null)
  const estimatedNextCycle =
    cycles.length > 0 ? Math.min(cycles.length, payments.length + 1) : null
  const nextCycle = nextByDate?.cycle ?? (hasActuals
    ? (cycles.find((cycle) => !cycle.isFullyActual && cycle.cycle >= (estimatedNextCycle ?? 1))?.cycle ??
      estimatedNextCycle)
    : estimatedNextCycle)
  const nextCycleRow = nextCycle
    ? cycles.find((cycle) => cycle.cycle === nextCycle)
    : undefined

  return {
    totalCapitalCents,
    paidPrincipalCents,
    outstandingCents,
    estimatedInterestRemainingCents,
    nextCycle,
    nextAmountCents: nextCycleRow?.estimatedTotalCents ?? 0,
    nextDueDate: nextCycleRow?.dueDate ?? null,
    progressPct: totalCapitalCents > 0 ? percentOf(paidPrincipalCents, totalCapitalCents) : 0,
  }
}

/** Reserva de cuotas de tarjeta con fecha en la ventana quincenal. */
export function cardPeriodReserve(args: {
  ref: PayPeriodRef
  rows: readonly CardScheduleRow[]
  payments: readonly CardPayment[]
}): { projectedCents: number; paidCents: number; reserveCents: number } {
  const projectedCents = sumCents(
    args.rows
      .filter((row) => row.dueDate && !row.isPaid && isDateInPayPeriodWindow(row.dueDate, args.ref))
      .map((row) => row.actualTotalCents ?? row.projectedPaymentCents),
  )
  const paidCents = sumCents(
    args.payments
      .filter((payment) =>
        isSamePayPeriod(
          resolvePayPeriod(payment.date, { kind: 'expense', period: null, periodMonth: null }),
          args.ref,
        ),
      )
      .map((payment) => payment.amountCents),
  )
  return {
    projectedCents,
    paidCents,
    reserveCents: Math.max(0, projectedCents - paidCents),
  }
}

type SimulationEntry = {
  purchase: CardPurchase
  balance: number
  ratePct: number
  basePayment: number
}

function startingEntries(
  purchases: readonly CardPurchase[],
  rates: readonly CardInterestRate[],
  payments: readonly CardPayment[],
): SimulationEntry[] {
  const active = purchases.filter((purchase) => !purchase.isCancelled)
  const totalCapital = sumCents(active.map((purchase) => purchase.capitalCents))
  const paidPrincipal = cardPaidPrincipal(payments)
  const entries = active.map((purchase) => {
    const rate = resolvePurchaseRate(purchase, rates)
    const schedule = buildAmortizationSchedule(
      purchase.capitalCents,
      purchase.installments,
      rate?.monthlyRate ?? 0,
    )
    const proportionalPaid =
      totalCapital > 0
        ? Math.round((paidPrincipal * purchase.capitalCents) / totalCapital)
        : 0
    return {
      purchase,
      balance: Math.max(0, purchase.capitalCents - proportionalPaid),
      ratePct: rate?.monthlyRate ?? 0,
      basePayment: schedule[0]?.paymentCents ?? purchase.bankInstallmentAmountCents ?? 0,
    }
  })
  return entries
}

function allocateProportional(
  entries: SimulationEntry[],
  amount: number,
): Map<string, number> {
  const result = new Map<string, number>()
  const totalBalance = sumCents(entries.map((entry) => entry.balance))
  if (amount <= 0 || totalBalance <= 0) return result
  let remaining = Math.min(amount, totalBalance)
  entries.forEach((entry, index) => {
    const isLast = index === entries.length - 1
    const share = isLast
      ? remaining
      : Math.min(
          entry.balance,
          Math.round((amount * entry.balance) / totalBalance),
        )
    const applied = Math.max(0, Math.min(share, entry.balance, remaining))
    if (applied > 0) result.set(entry.purchase.id, applied)
    remaining -= applied
  })
  if (remaining > 0) {
    for (const entry of entries) {
      if (remaining <= 0) break
      const already = result.get(entry.purchase.id) ?? 0
      const applied = Math.min(entry.balance - already, remaining)
      if (applied > 0) {
        result.set(entry.purchase.id, already + applied)
        remaining -= applied
      }
    }
  }
  return result
}

function allocateExtra(
  entries: SimulationEntry[],
  amount: number,
  strategy: 'extra' | 'target' | 'distribute',
  targetPurchaseId: string | null,
): Map<string, number> {
  if (amount <= 0) return new Map()
  if (strategy === 'distribute') return allocateProportional(entries, amount)

  const result = new Map<string, number>()
  let remaining = amount

  if (strategy === 'target') {
    const target =
      entries.find((entry) => entry.purchase.id === targetPurchaseId) ??
      [...entries].sort((a, b) => b.balance - a.balance)[0]
    if (target) {
      const applied = Math.min(target.balance, remaining)
      if (applied > 0) {
        result.set(target.purchase.id, applied)
        remaining -= applied
      }
    }
    if (remaining > 0) {
      const rest = entries.filter((entry) => entry.purchase.id !== target?.purchase.id)
      for (const [id, value] of allocateProportional(
        rest.filter((entry) => entry.balance > 0),
        remaining,
      )) {
        result.set(id, value)
      }
    }
    return result
  }

  // 'extra': saldar primero la compra con mayor saldo y continuar con la siguiente.
  const ordered = [...entries].sort((a, b) => b.balance - a.balance)
  for (const entry of ordered) {
    if (remaining <= 0) break
    const applied = Math.min(entry.balance, remaining)
    if (applied > 0) {
      result.set(entry.purchase.id, applied)
      remaining -= applied
    }
  }
  return result
}

function simulateScenario(
  entries: readonly SimulationEntry[],
  extraMonthlyCents: number,
  strategy: 'base' | 'extra' | 'target' | 'distribute',
  targetPurchaseId: string | null,
): CardScenario {
  const state = entries.map((entry) => ({ ...entry }))
  let months = 0
  let totalPaid = 0
  let totalInterest = 0
  let firstMonthOutflow = 0
  let completed = state.every((entry) => entry.balance <= 0)

  while (!completed && months < 600) {
    months += 1
    let monthOutflow = 0

    for (const entry of state) {
      if (entry.balance <= 0) continue
      const interest = roundToPeso((entry.balance * entry.ratePct) / 100)
      const due = entry.balance + interest
      const payment = Math.min(entry.basePayment, due)
      const principal = payment - interest
      entry.balance = Math.max(0, entry.balance - principal)
      totalPaid += payment
      totalInterest += interest
      monthOutflow += payment
    }

    if (strategy !== 'base' && extraMonthlyCents > 0) {
      const active = state.filter((entry) => entry.balance > 0)
      const allocations = allocateExtra(
        active,
        extraMonthlyCents,
        strategy === 'target' ? 'target' : strategy === 'distribute' ? 'distribute' : 'extra',
        targetPurchaseId,
      )
      for (const entry of state) {
        const extra = allocations.get(entry.purchase.id) ?? 0
        if (extra > 0) {
          entry.balance = Math.max(0, entry.balance - extra)
          totalPaid += extra
          monthOutflow += extra
        }
      }
    }

    if (months === 1) firstMonthOutflow = monthOutflow
    completed = state.every((entry) => entry.balance <= 0)
  }

  return {
    strategy,
    label: '',
    months,
    firstMonthOutflowCents: firstMonthOutflow,
    totalPaidCents: totalPaid,
    totalInterestCents: totalInterest,
    savingsVsBaseCents: 0,
    averageMonthlyCents: months > 0 ? Math.round(totalPaid / months) : 0,
    completed,
  }
}

/**
 * Compara estrategias de pago. Supone que el abono adicional reduce capital y
 * acorta el plazo (supuesto de proyección; las condiciones del banco prevalecen).
 * La cuota base se toma de la amortización estimada, no del valor informado por BBVA.
 */
export function simulateCardScenarios(args: {
  purchases: readonly CardPurchase[]
  rates: readonly CardInterestRate[]
  payments: readonly CardPayment[]
  extraMonthlyCents: number
  targetPurchaseId: string | null
}): CardScenario[] {
  const entries = startingEntries(args.purchases, args.rates, args.payments)
  if (entries.length === 0 || entries.every((entry) => entry.balance <= 0)) {
    return []
  }

  const base = simulateScenario(entries, 0, 'base', null)
  const extra = Math.max(0, args.extraMonthlyCents)
  const results: CardScenario[] = [
    { ...base, label: 'A · Cuotas normales' },
    { ...simulateScenario(entries, extra, 'extra', null), label: 'B · Abono adicional al mayor saldo' },
    {
      ...simulateScenario(entries, extra, 'target', args.targetPurchaseId),
      label: 'C · Priorizar una compra',
    },
    {
      ...simulateScenario(entries, extra, 'distribute', null),
      label: 'D · Distribuir el abono',
    },
  ]

  return results.map((scenario) => ({
    ...scenario,
    savingsVsBaseCents: base.totalInterestCents - scenario.totalInterestCents,
  }))
}
