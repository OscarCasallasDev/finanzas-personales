import { Link } from 'react-router-dom'
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarClock,
  CreditCard,
  HandCoins,
  PiggyBank,
  Wallet,
} from 'lucide-react'
import { useQuickAdd } from '@/components/layout/app-shell'
import { PageHeader } from '@/components/shared/page-header'
import { PeriodSelector } from '@/components/shared/period-selector'
import { SeedInitialDataCard } from '@/components/shared/seed-initial-data'
import { EmptyState, ErrorState, LoadingCards } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { useAccounts } from '@/hooks/use-accounts'
import {
  useCardActuals,
  useCardPayments,
  useCardPurchases,
  useCardRates,
  useCreditCards,
} from '@/hooks/use-credit-cards'
import { useDebtPayments, useDebts } from '@/hooks/use-debts'
import { useIncomeSchedules } from '@/hooks/use-income-schedules'
import { usePayPeriodPlans } from '@/hooks/use-pay-period-plans'
import { usePeriod } from '@/hooks/use-period'
import {
  usePhase3Ready,
  useReserveAllocations,
  useReserveTargets,
} from '@/hooks/use-reserves'
import { useSavingsContributions } from '@/hooks/use-savings'
import { useTransactions } from '@/hooks/use-transactions'
import { buildDebtProgress } from '@/domain/financial'
import {
  currentPayPeriod,
  payPeriodMonthLabel,
  payPeriodsForMonth,
  payPeriodWindow,
  personalDebtReserveForPeriod,
  summarizeMonth,
  summarizePayPeriod,
  PAY_PERIOD_LABELS,
} from '@/domain/pay-periods'
import {
  buildCardScheduleRows,
  buildCardSummary,
  cardOutstanding,
  cardPeriodReserve,
} from '@/domain/credit-card'
import { computeGlobalAvailability, reserveAllocationsForPeriod } from '@/domain/reserves'
import { formatDateShort, makeISODate, periodLabel, todayISO } from '@/lib/dates'
import { formatCOP, sumCents } from '@/lib/money'
import { cn, toErrorMessage } from '@/lib/utils'
import type { CardScheduleRow, Transaction } from '@/types/domain'

type UpcomingItem = {
  id: string
  date: string | null
  name: string
  amountCents: number
  kind: 'fixed' | 'expense' | 'card' | 'debt'
  link: string
}

const UPCOMING_KIND_LABELS: Record<UpcomingItem['kind'], string> = {
  fixed: 'Gasto fijo',
  expense: 'Gasto',
  card: 'Tarjeta',
  debt: 'Deuda',
}

function cardRowsFor(
  card: { id: string } & Parameters<typeof buildCardScheduleRows>[0]['card'],
  purchases: Parameters<typeof buildCardScheduleRows>[0]['purchases'],
  rates: Parameters<typeof buildCardScheduleRows>[0]['rates'],
  actuals: Parameters<typeof buildCardScheduleRows>[0]['actuals'],
): CardScheduleRow[] {
  const cardPurchases = purchases.filter((purchase) => purchase.cardId === card.id)
  return buildCardScheduleRows({
    card,
    purchases: cardPurchases,
    rates: rates.filter((rate) => rate.cardId === card.id),
    actuals: actuals.filter((actual) =>
      cardPurchases.some((purchase) => purchase.id === actual.purchaseId),
    ),
  })
}

function nextPayments(
  transactions: readonly Transaction[],
  cards: ReadonlyArray<{
    name: string
    nextAmountCents: number
    nextDueDate: string | null
  }>,
  debtProgress: Array<{
    debt: { id: string; name: string; dueDate: string | null }
    isPaid: boolean
    outstandingCents: number
  }>,
): UpcomingItem[] {
  const items: UpcomingItem[] = [
    ...transactions
      .filter((transaction) => transaction.type === 'expense' && transaction.status === 'pending')
      .map((transaction) => ({
        id: `tx-${transaction.id}`,
        date: transaction.dueDate ?? transaction.date,
        name: transaction.name,
        amountCents: transaction.expectedAmountCents ?? transaction.amountCents,
        kind: (transaction.expenseKind === 'fixed' ? 'fixed' : 'expense') as UpcomingItem['kind'],
        link: transaction.expenseKind === 'fixed' ? '/gastos-fijos' : '/gastos',
      })),
    ...cards
      .filter((card) => card.nextAmountCents > 0)
      .map((card, index) => ({
        id: `card-${index}`,
        date: card.nextDueDate,
        name: `Cuota ${card.name}`,
        amountCents: card.nextAmountCents,
        kind: 'card' as const,
        link: '/tarjeta',
      })),
    ...debtProgress
      .filter((row) => !row.isPaid && row.debt.dueDate)
      .map((row) => ({
        id: `debt-${row.debt.id}`,
        date: row.debt.dueDate,
        name: `Deuda · ${row.debt.name}`,
        amountCents: row.outstandingCents,
        kind: 'debt' as const,
        link: '/deudas',
      })),
  ]

  return items
    .sort((a, b) => {
      if (a.date && b.date) return a.date.localeCompare(b.date)
      if (a.date) return -1
      if (b.date) return 1
      return a.name.localeCompare(b.name)
    })
    .slice(0, 6)
}

export function DashboardPage() {
  const { period } = usePeriod()
  const { openQuickAdd } = useQuickAdd()
  const phase3Ready = usePhase3Ready()
  const transactionsQuery = useTransactions()
  const accountsQuery = useAccounts()
  const schedulesQuery = useIncomeSchedules()
  const plansQuery = usePayPeriodPlans()
  const contributionsQuery = useSavingsContributions()
  const debtsQuery = useDebts()
  const debtPaymentsQuery = useDebtPayments()
  const cardsQuery = useCreditCards()
  const ratesQuery = useCardRates()
  const purchasesQuery = useCardPurchases()
  const actualsQuery = useCardActuals()
  const paymentsQuery = useCardPayments()
  const targetsQuery = useReserveTargets(phase3Ready)
  const allocationsQuery = useReserveAllocations(phase3Ready)

  const primaryQueries = [
    transactionsQuery,
    accountsQuery,
    schedulesQuery,
    plansQuery,
    contributionsQuery,
    debtsQuery,
    debtPaymentsQuery,
    cardsQuery,
    ratesQuery,
    purchasesQuery,
    actualsQuery,
    paymentsQuery,
  ]
  const loading = primaryQueries.some((query) => query.isPending)
  const error = primaryQueries.find((query) => query.error)?.error

  const transactions = transactionsQuery.data ?? []
  const accounts = accountsQuery.data ?? []
  const schedules = schedulesQuery.data ?? []
  const plans = plansQuery.data ?? []
  const contributions = contributionsQuery.data ?? []
  const debts = debtsQuery.data ?? []
  const debtPayments = debtPaymentsQuery.data ?? []
  const cards = cardsQuery.data ?? []
  const rates = ratesQuery.data ?? []
  const purchases = purchasesQuery.data ?? []
  const actuals = actualsQuery.data ?? []
  const cardPayments = paymentsQuery.data ?? []
  const reserveTargets = phase3Ready ? (targetsQuery.data ?? []) : []
  const reserveAllocations = phase3Ready ? (allocationsQuery.data ?? []) : []

  const activeCards = cards.filter((card) => card.isActive)
  const activeCardIds = new Set(activeCards.map((card) => card.id))
  const activePurchases = purchases.filter((purchase) => activeCardIds.has(purchase.cardId))
  const activeCardPayments = cardPayments.filter((payment) => activeCardIds.has(payment.cardId))
  const activeActuals = actuals.filter((actual) =>
    activePurchases.some((purchase) => purchase.id === actual.purchaseId),
  )

  const cardDetails = activeCards.map((card) => {
    const rows = cardRowsFor(card, activePurchases, rates, activeActuals)
    const payments = activeCardPayments.filter((payment) => payment.cardId === card.id)
    const summary = buildCardSummary({
      card,
      purchases: activePurchases.filter((purchase) => purchase.cardId === card.id),
      rates: rates.filter((rate) => rate.cardId === card.id),
      actuals: activeActuals.filter((actual) =>
        activePurchases.some(
          (purchase) => purchase.id === actual.purchaseId && purchase.cardId === card.id,
        ),
      ),
      payments,
      today: todayISO(),
    })
    const hasTarget = reserveTargets.some(
      (target) => target.isActive && target.kind === 'card' && target.linkedId === card.id,
    )
    return { card, rows, summary, hasTarget }
  })
  const allCardRows = cardDetails.flatMap((detail) => detail.rows)
  const hasAnyCardTarget = cardDetails.some((detail) => detail.hasTarget)
  const cardFallbackCents = sumCents(
    cardDetails.filter((detail) => !detail.hasTarget).map((detail) => detail.summary.nextAmountCents),
  )
  const cardsOutstanding = sumCents(
    activeCards.map((card) =>
      cardOutstanding(
        activePurchases.filter((purchase) => purchase.cardId === card.id),
        activeCardPayments.filter((payment) => payment.cardId === card.id),
      ),
    ),
  )

  const availability = computeGlobalAvailability({
    accounts,
    transactions,
    contributions,
    reserveTargets,
    cardFallbackCents,
  })

  const debtProgress = buildDebtProgress(debts, debtPayments)
  const personalOutstanding = sumCents(debtProgress.map((row) => row.outstandingCents))
  const debtsPending = personalOutstanding + cardsOutstanding
  const monthPeriods = payPeriodsForMonth(period.year, period.month)
  const hasDebtTarget = reserveTargets.some((target) => target.isActive && target.kind === 'debt')

  const currentRef = currentPayPeriod()
  const planFor = (ref: { year: number; month: number; period: 'mid' | 'end' }) =>
    plans.find(
      (plan) =>
        plan.period === ref.period &&
        plan.periodMonth === makeISODate(ref.year, ref.month, 1),
    ) ?? null
  const monthReserveAllocations = {
    mid: reserveAllocationsForPeriod(reserveTargets, reserveAllocations, monthPeriods[0]),
    end: reserveAllocationsForPeriod(reserveTargets, reserveAllocations, monthPeriods[1]),
  }
  const monthCardReserve = {
    mid: hasAnyCardTarget
      ? 0
      : cardPeriodReserve({
          ref: monthPeriods[0],
          rows: allCardRows,
          payments: activeCardPayments,
        }).reserveCents,
    end: hasAnyCardTarget
      ? 0
      : cardPeriodReserve({
          ref: monthPeriods[1],
          rows: allCardRows,
          payments: activeCardPayments,
        }).reserveCents,
  }
  const monthDebtReserve = {
    mid: hasDebtTarget ? 0 : personalDebtReserveForPeriod(debts, debtPayments, monthPeriods[0]),
    end: hasDebtTarget ? 0 : personalDebtReserveForPeriod(debts, debtPayments, monthPeriods[1]),
  }
  const monthSummaryWithReserves = summarizeMonth({
    year: period.year,
    month: period.month,
    transactions,
    contributions,
    schedules,
    plans,
    cardReserveByPeriod: monthCardReserve,
    debtsDueByPeriod: monthDebtReserve,
    reserveAllocationsByPeriod: monthReserveAllocations,
  })

  const currentCardReserve = hasAnyCardTarget
    ? 0
    : cardPeriodReserve({
        ref: currentRef,
        rows: allCardRows,
        payments: activeCardPayments,
      }).reserveCents
  const currentDebtReserve = hasDebtTarget
    ? 0
    : personalDebtReserveForPeriod(debts, debtPayments, currentRef)
  const currentReserveAllocations = reserveAllocationsForPeriod(
    reserveTargets,
    reserveAllocations,
    currentRef,
  )
  const currentSummary = summarizePayPeriod({
    ref: currentRef,
    transactions,
    contributions,
    schedules,
    plan: planFor(currentRef),
    cardReserveCents: currentCardReserve,
    debtsDueCents: currentDebtReserve,
    reserveAllocationsCents: currentReserveAllocations,
  })

  const segments = [
    { label: 'Gastos', value: currentSummary.expensePaidCents, className: 'bg-expense' },
    { label: 'Obligaciones', value: currentSummary.pendingObligationsCents, className: 'bg-warning' },
    {
      label: 'Reservas',
      value: currentSummary.reserveAllocationsCents + currentSummary.cardReserveCents + currentSummary.debtsDueCents,
      className: 'bg-info',
    },
    { label: 'Ahorro', value: currentSummary.savingsCents, className: 'bg-primary' },
    { label: 'Disponible', value: Math.max(0, currentSummary.availableCents), className: 'bg-income/50' },
  ].filter((segment) => segment.value > 0)
  const segmentTotal = Math.max(
    currentSummary.totalReceivedCents,
    sumCents(segments.map((segment) => segment.value)),
  )

  const upcoming = nextPayments(
    transactions,
    cardDetails.map((detail) => ({
      name: detail.card.name,
      nextAmountCents: detail.summary.nextAmountCents,
      nextDueDate: detail.summary.nextDueDate,
    })),
    debtProgress.map((row) => ({
      debt: { id: row.debt.id, name: row.debt.name, dueDate: row.debt.dueDate },
      isPaid: row.isPaid,
      outstandingCents: row.outstandingCents,
    })),
  )

  if (loading) {
    return (
      <>
        <PageHeader
          title="Inicio"
          description="Tu dinero, claro y al día."
          actions={<PeriodSelector />}
        />
        <div className="space-y-4">
          <LoadingCards count={4} />
          <LoadingCards count={2} />
        </div>
      </>
    )
  }

  if (error) {
    return (
      <>
        <PageHeader title="Inicio" description="Tu dinero, claro y al día." />
        <ErrorState
          message={toErrorMessage(error)}
          onRetry={() => primaryQueries.forEach((query) => void query.refetch())}
        />
      </>
    )
  }

  const availableNegative = availability.availableCents < 0
  const monthHint = monthSummaryWithReserves.loanIncomeCents > 0
    ? `Préstamos: ${formatCOP(monthSummaryWithReserves.loanIncomeCents)} (aparte)`
    : 'Solo ingresos ganados'

  return (
    <>
      <PageHeader
        title="Inicio"
        description="Tu dinero, claro y al día."
        actions={<PeriodSelector />}
      />

      <div className="space-y-4">
        <SeedInitialDataCard compact hideWhenSeeded />

        <Card className="relative overflow-hidden border-primary/20 p-5 sm:p-6">
          <div
            aria-hidden
            className="pointer-events-none absolute -right-24 -top-28 size-72 rounded-full bg-primary/10 blur-3xl"
          />
          <div className="relative">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.16em] text-subtle">
                  Disponible para gastar
                </p>
                <p
                  className={cn(
                    'mt-1.5 tabular text-[34px] font-semibold leading-none tracking-tight sm:text-[42px]',
                    availableNegative ? 'text-expense' : 'text-foreground',
                  )}
                >
                  {formatCOP(availability.availableCents)}
                </p>
                <p className="mt-2 text-xs text-muted">
                  {availableNegative
                    ? `Tus reservas superan el saldo en cuentas por ${formatCOP(Math.abs(availability.availableCents))}.`
                    : 'Es lo que queda después de separar gastos pendientes, cuotas, reservas y ahorro.'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => openQuickAdd('expense')}>
                  <ArrowUpRight className="size-4" />
                  Registrar gasto
                </Button>
                <Button variant="secondary" onClick={() => openQuickAdd('income')}>
                  <ArrowDownLeft className="size-4 text-income" />
                  Registrar ingreso
                </Button>
                <Button variant="secondary" onClick={() => openQuickAdd('transfer')}>
                  <ArrowLeftRight className="size-4 text-info" />
                  Transferir
                </Button>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-border/70 pt-4 sm:grid-cols-3">
              <div>
                <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-subtle">
                  <Wallet className="size-3.5" /> Saldo en cuentas
                </p>
                <p className="tabular mt-1 text-lg font-semibold sm:text-xl">
                  {formatCOP(availability.realBalanceCents)}
                </p>
              </div>
              <div>
                <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-subtle">
                  <PiggyBank className="size-3.5" /> Reservado
                </p>
                <p className="tabular mt-1 text-lg font-semibold text-warning sm:text-xl">
                  {formatCOP(availability.reservedCents)}
                </p>
                <p className="text-[10px] text-subtle">
                  Pendientes {formatCOP(availability.pendingObligationsCents)} · Ahorro{' '}
                  {formatCOP(availability.savingsCents)} · Reservas{' '}
                  {formatCOP(availability.reserveTargetsCents + availability.cardFallbackCents)}
                </p>
              </div>
              <div className="col-span-2 border-t border-border/70 pt-3 sm:col-span-1 sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0">
                <p className="text-[11px] uppercase tracking-wide text-subtle">Deudas pendientes</p>
                <p className="tabular mt-1 text-lg font-semibold text-expense sm:text-xl">
                  {formatCOP(debtsPending)}
                </p>
                <p className="text-[10px] text-subtle">
                  Tarjeta {formatCOP(cardsOutstanding)} · Personal {formatCOP(personalOutstanding)}
                </p>
              </div>
            </div>
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-sm font-semibold">Resumen de {periodLabel(period).toLowerCase()}</p>
              <p className="text-xs text-subtle">{monthHint}</p>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/reportes">Ver estadísticas</Link>
            </Button>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-subtle">
                <ArrowDownLeft className="size-3.5 text-income" /> Ingresos
              </p>
              <p className="tabular mt-1 text-lg font-semibold text-income sm:text-xl">
                {formatCOP(monthSummaryWithReserves.incomeReceivedCents)}
              </p>
            </div>
            <div>
              <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-subtle">
                <ArrowUpRight className="size-3.5 text-expense" /> Gastos
              </p>
              <p className="tabular mt-1 text-lg font-semibold text-expense sm:text-xl">
                {formatCOP(monthSummaryWithReserves.expensePaidCents)}
              </p>
            </div>
            <div>
              <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-subtle">
                <PiggyBank className="size-3.5 text-primary" /> Ahorro
              </p>
              <p className="tabular mt-1 text-lg font-semibold sm:text-xl">
                {formatCOP(monthSummaryWithReserves.savingsCents)}
              </p>
            </div>
            <div>
              <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-subtle">
                <CreditCard className="size-3.5 text-warning" /> Deudas
              </p>
              <p className="tabular mt-1 text-lg font-semibold sm:text-xl">
                {formatCOP(debtsPending)}
              </p>
            </div>
          </div>
        </Card>

        <div className="grid gap-4 xl:grid-cols-2">
          <Card>
            <CardHeader className="flex-row items-start justify-between gap-3">
              <div>
                <CardTitle>Mi quincena</CardTitle>
                <CardDescription>
                  {PAY_PERIOD_LABELS[currentRef.period]} · {payPeriodMonthLabel(currentRef)}
                  {' · '}cubre hasta {formatDateShort(payPeriodWindow(currentRef).end)}
                </CardDescription>
              </div>
              <Button variant="secondary" size="sm" asChild>
                <Link to="/quincenas">Ver detalle</Link>
              </Button>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <p className="text-[11px] uppercase tracking-wide text-subtle">Recibido</p>
                  <p className="tabular text-2xl font-semibold">
                    {formatCOP(currentSummary.totalReceivedCents)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] uppercase tracking-wide text-subtle">Disponible</p>
                  <p
                    className={cn(
                      'tabular text-2xl font-semibold',
                      currentSummary.availableCents < 0 ? 'text-expense' : 'text-primary',
                    )}
                  >
                    {formatCOP(currentSummary.availableCents)}
                  </p>
                </div>
              </div>

              {currentSummary.totalReceivedCents > 0 && (
                <div className="mt-3 flex h-2 w-full overflow-hidden rounded-full bg-elevated">
                  {segments.map((segment) => (
                    <div
                      key={segment.label}
                      className={segment.className}
                      style={{
                        width: `${segmentTotal > 0 ? (segment.value / segmentTotal) * 100 : 0}%`,
                      }}
                      title={`${segment.label}: ${formatCOP(segment.value)}`}
                    />
                  ))}
                </div>
              )}

              <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs sm:grid-cols-3">
                {segments.map((segment) => (
                  <span key={segment.label} className="flex items-center justify-between gap-2 sm:justify-start">
                    <span className="inline-flex items-center gap-1.5 text-subtle">
                      <span className={cn('size-2 rounded-full', segment.className)} />
                      {segment.label}
                    </span>
                    <span className="tabular text-muted">{formatCOP(segment.value)}</span>
                  </span>
                ))}
              </div>

              {currentSummary.pendingObligationsCents > 0 && (
                <p className="mt-3 text-[11px] text-subtle">
                  Aún quedan {formatCOP(currentSummary.pendingObligationsCents)} en obligaciones
                  pendientes de este período.
                </p>
              )}
              {currentSummary.loanIncomeCents > 0 && (
                <p className="mt-1 text-[11px] text-subtle">
                  Incluye {formatCOP(currentSummary.loanIncomeCents)} de un préstamo recibido.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-start justify-between gap-3">
              <div>
                <CardTitle>Próximos pagos</CardTitle>
                <CardDescription>Lo que viene primero.</CardDescription>
              </div>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/gastos-fijos">Gastos fijos</Link>
              </Button>
            </CardHeader>
            <CardContent>
              {upcoming.length === 0 ? (
                <EmptyState
                  icon={CalendarClock}
                  title="Sin pagos pendientes"
                  description="Cuando tengas obligaciones o cuotas por pagar aparecerán aquí."
                />
              ) : (
                <div className="divide-y divide-border/70">
                  {upcoming.map((item) => (
                    <Link
                      key={item.id}
                      to={item.link}
                      className="flex items-center gap-3 py-2.5 text-sm transition-colors hover:text-primary"
                    >
                      <span
                        className={cn(
                          'grid size-8 shrink-0 place-items-center rounded-lg text-[10px] font-semibold',
                          item.kind === 'card'
                            ? 'bg-info/10 text-info'
                            : item.kind === 'debt'
                              ? 'bg-warning/10 text-warning'
                              : 'bg-elevated text-muted',
                        )}
                      >
                        {item.kind === 'card' ? (
                          <CreditCard className="size-3.5" />
                        ) : item.kind === 'debt' ? (
                          <HandCoins className="size-3.5" />
                        ) : (
                          <CalendarClock className="size-3.5" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{item.name}</span>
                        <span className="text-[11px] text-subtle">
                          {UPCOMING_KIND_LABELS[item.kind]} ·{' '}
                          {item.date ? formatDateShort(item.date) : 'Fecha por confirmar'}
                        </span>
                      </span>
                      <span className="tabular text-xs font-semibold">
                        {formatCOP(item.amountCents)}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <p className="pb-1 text-center text-[11px] text-subtle">
          <Link to="/reservas" className="hover:text-foreground">
            Administrar reservas
          </Link>{' '}
          ·{' '}
          <Link to="/quincenas" className="hover:text-foreground">
            Planificar mi quincena
          </Link>{' '}
          ·{' '}
          <Link to="/transferencias" className="hover:text-foreground">
            Transferencias
          </Link>
        </p>
      </div>
    </>
  )
}
