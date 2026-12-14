import { percentOf, sumCents } from '@/lib/money'
import type {
  Account,
  GlobalAvailability,
  PayPeriodRef,
  ReserveAllocation,
  ReserveProgress,
  ReserveTarget,
  SavingsContribution,
  Transaction,
} from '@/types/domain'
import { isSamePayPeriod, resolvePayPeriod } from './pay-periods'
import { netWorth } from './financial'

export function buildReserveProgress(
  targets: readonly ReserveTarget[],
  allocations: readonly ReserveAllocation[],
): ReserveProgress[] {
  return targets.map((target) => {
    const targetAllocations = allocations
      .filter((allocation) => allocation.targetId === target.id)
      .sort((a, b) =>
        `${a.periodMonth}-${a.period}`.localeCompare(`${b.periodMonth}-${b.period}`),
      )
    const reservedCents = sumCents(targetAllocations.map((allocation) => allocation.amountCents))
    return {
      target,
      reservedCents,
      remainingCents: Math.max(0, target.targetAmountCents - reservedCents),
      progressPct: percentOf(reservedCents, target.targetAmountCents),
      allocations: targetAllocations,
    }
  })
}

/** Reservas asignadas a una quincena concreta (solo objetivos activos). */
export function reserveAllocationsForPeriod(
  targets: readonly ReserveTarget[],
  allocations: readonly ReserveAllocation[],
  ref: PayPeriodRef,
): number {
  const activeIds = new Set(targets.filter((target) => target.isActive).map((target) => target.id))
  return sumCents(
    allocations
      .filter(
        (allocation) =>
          activeIds.has(allocation.targetId) &&
          isSamePayPeriod(
            resolvePayPeriod(`${allocation.periodMonth.slice(0, 7)}-15`, {
              period: allocation.period,
              periodMonth: allocation.periodMonth,
            }),
            ref,
          ),
      )
      .map((allocation) => allocation.amountCents),
  )
}

/**
 * Disponible global = saldo real de cuentas − reservas vigentes.
 * Reservas vigentes = gastos pendientes + objetivos de reserva activos completos
 * + próxima cuota de tarjeta sin objetivo + ahorro aportado.
 */
export function computeGlobalAvailability(args: {
  accounts: readonly Account[]
  transactions: readonly Transaction[]
  contributions: readonly SavingsContribution[]
  reserveTargets: readonly ReserveTarget[]
  cardFallbackCents: number
}): GlobalAvailability {
  const realBalanceCents = netWorth(args.accounts, args.transactions)
  const pendingObligationsCents = sumCents(
    args.transactions
      .filter((transaction) => transaction.type === 'expense' && transaction.status === 'pending')
      .map((transaction) => transaction.amountCents),
  )
  const savingsCents = sumCents(
    args.contributions.map((contribution) => contribution.amountCents),
  )
  const reserveTargetsCents = sumCents(
    args.reserveTargets
      .filter((target) => target.isActive)
      .map((target) => target.targetAmountCents),
  )
  const cardFallbackCents = Math.max(0, args.cardFallbackCents)
  const reservedCents =
    pendingObligationsCents + savingsCents + reserveTargetsCents + cardFallbackCents

  return {
    realBalanceCents,
    pendingObligationsCents,
    savingsCents,
    reserveTargetsCents,
    cardFallbackCents,
    reservedCents,
    availableCents: realBalanceCents - reservedCents,
  }
}
