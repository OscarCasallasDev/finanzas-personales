import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Loader2,
  LockKeyhole,
  Pencil,
  PiggyBank,
  Plus,
  Repeat,
  Target,
  Wallet,
} from 'lucide-react'
import { useQuickAdd } from '@/components/layout/app-shell'
import { PageHeader } from '@/components/shared/page-header'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/shared/states'
import { StatCard } from '@/components/shared/stat-card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { useToast } from '@/components/ui/toast'
import { useBudgetAllocations } from '@/hooks/use-budget-allocations'
import { useBudgetSettings, useBudgets } from '@/hooks/use-budgets'
import { useCategories } from '@/hooks/use-categories'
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
import { useGenerateRecurringExpenses } from '@/hooks/use-recurring'
import { useEnsurePhase4Month } from '@/hooks/use-seed'
import {
  usePhase3Ready,
  useReserveAllocations,
  useReserveTargets,
} from '@/hooks/use-reserves'
import { useSavingsContributions } from '@/hooks/use-savings'
import {
  useMoveTransactionPeriod,
  useTransactions,
} from '@/hooks/use-transactions'
import {
  allocationSummary,
  buildPeriodBudgetRows,
  currentPayPeriod,
  isDateInPayPeriodWindow,
  isSamePayPeriod,
  nextPayPeriod,
  payPeriodLabel,
  payPeriodMonthLabel,
  payPeriodPayDate,
  payPeriodWindow,
  personalDebtReserveForPeriod,
  previousPayPeriod,
  scheduleMatchesPeriod,
  summarizePayPeriod,
  transactionPayPeriod,
  OBLIGATION_STATE_LABELS,
  obligationState,
} from '@/domain/pay-periods'
import {
  buildCardScheduleRows,
  cardOutstanding,
  cardPeriodReserve,
} from '@/domain/credit-card'
import { buildReferenceDistribution } from '@/domain/financial'
import {
  buildReserveProgress,
  reserveAllocationsForPeriod,
} from '@/domain/reserves'
import { addMonthsToPeriod, formatDateShort, makeISODate } from '@/lib/dates'
import { formatCOP, formatPercent, sumCents } from '@/lib/money'
import { cn, toErrorMessage } from '@/lib/utils'
import type {
  IncomeSchedule,
  PayPeriod,
  PayPeriodRef,
  PeriodBudgetRow,
  ReserveTarget,
  Transaction,
} from '@/types/domain'
import { BudgetAllocationDialog } from '../components/budget-allocation-dialog'
import { IncomeScheduleDialog } from '../components/income-schedule-dialog'
import { PeriodPlanDialog } from '../components/period-plan-dialog'
import { ObligationPaymentDialog } from '@/modules/expenses/components/obligation-payment-dialog'
import { TransactionFormDialog } from '@/modules/transactions/components/transaction-form-dialog'
import { ReserveAllocationDialog } from '@/modules/reservas/components/reserve-allocation-dialog'
import { ReserveTargetDialog } from '@/modules/reservas/components/reserve-target-dialog'

function stateVariant(state: ReturnType<typeof obligationState>): 'income' | 'warning' | 'expense' | 'muted' {
  if (state === 'paid') return 'income'
  if (state === 'due_soon') return 'warning'
  if (state === 'overdue') return 'expense'
  return 'muted'
}

export function QuincenasPage() {
  const toast = useToast()
  const { openQuickAdd } = useQuickAdd()
  const [ref, setRef] = useState<PayPeriodRef>(() => currentPayPeriod())

  const transactionsQuery = useTransactions()
  const categoriesQuery = useCategories()
  const schedulesQuery = useIncomeSchedules()
  const plansQuery = usePayPeriodPlans()
  const contributionsQuery = useSavingsContributions()
  const budgetsQuery = useBudgets(ref.year)
  const allocationsQuery = useBudgetAllocations()
  const debtsQuery = useDebts()
  const debtPaymentsQuery = useDebtPayments()
  const cardsQuery = useCreditCards()
  const ratesQuery = useCardRates()
  const purchasesQuery = useCardPurchases()
  const actualsQuery = useCardActuals()
  const cardPaymentsQuery = useCardPayments()
  const settingsQuery = useBudgetSettings()
  const phase3Ready = usePhase3Ready()
  const reserveTargetsQuery = useReserveTargets(phase3Ready)
  const reserveAllocationsQuery = useReserveAllocations(phase3Ready)
  const generateMutation = useGenerateRecurringExpenses()
  const { mutate: ensurePhase4Month } = useEnsurePhase4Month()
  const moveMutation = useMoveTransactionPeriod()

  const [scheduleDialogOpen, setScheduleDialogOpen] = useState(false)
  const [editingSchedule, setEditingSchedule] = useState<IncomeSchedule | null>(null)
  const [incomeDraft, setIncomeDraft] = useState<IncomeSchedule | null>(null)
  const [planDialogOpen, setPlanDialogOpen] = useState(false)
  const [allocationRow, setAllocationRow] = useState<PeriodBudgetRow | null>(null)
  const [paymentTransaction, setPaymentTransaction] = useState<Transaction | null>(null)
  const [reserveTargetDialogOpen, setReserveTargetDialogOpen] = useState(false)
  const [allocatingTarget, setAllocatingTarget] = useState<ReserveTarget | null>(null)

  const queries = [
    transactionsQuery,
    categoriesQuery,
    schedulesQuery,
    plansQuery,
    contributionsQuery,
    budgetsQuery,
    allocationsQuery,
    debtsQuery,
    debtPaymentsQuery,
    cardsQuery,
    ratesQuery,
    purchasesQuery,
    actualsQuery,
    cardPaymentsQuery,
    settingsQuery,
  ]
  const reservesLoading =
    phase3Ready && (reserveTargetsQuery.isPending || reserveAllocationsQuery.isPending)
  const loading = queries.some((query) => query.isPending) || reservesLoading
  const error =
    queries.find((query) => query.error)?.error ??
    (phase3Ready ? (reserveTargetsQuery.error ?? reserveAllocationsQuery.error) : null)

  const transactions = transactionsQuery.data ?? []
  const categories = categoriesQuery.data ?? []
  const schedules = schedulesQuery.data ?? []
  const plans = plansQuery.data ?? []
  const contributions = contributionsQuery.data ?? []
  const budgets = budgetsQuery.data ?? []
  const allocations = allocationsQuery.data ?? []
  const debts = debtsQuery.data ?? []
  const debtPayments = debtPaymentsQuery.data ?? []
  const cards = cardsQuery.data ?? []
  const rates = ratesQuery.data ?? []
  const purchases = purchasesQuery.data ?? []
  const actuals = actualsQuery.data ?? []
  const cardPayments = cardPaymentsQuery.data ?? []
  const settings = settingsQuery.data ?? { needsPct: 50, wantsPct: 30, savingsPct: 20 }
  const reserveTargets = phase3Ready ? (reserveTargetsQuery.data ?? []) : []
  const reserveAllocations = phase3Ready ? (reserveAllocationsQuery.data ?? []) : []
  const activeReserveTargets = reserveTargets.filter((target) => target.isActive)
  const reserveProgress = buildReserveProgress(activeReserveTargets, reserveAllocations)

  const plan = plans.find(
    (item) =>
      item.period === ref.period && item.periodMonth === makeISODate(ref.year, ref.month, 1),
  )
  const activeCard = cards.find((card) => card.isActive) ?? cards[0] ?? null
  const activePurchases = activeCard
    ? purchases.filter((purchase) => purchase.cardId === activeCard.id)
    : []
  const activeActuals = activeCard
    ? actuals.filter((actual) =>
        activePurchases.some((purchase) => purchase.id === actual.purchaseId),
      )
    : []
  const activePayments = activeCard
    ? cardPayments.filter((payment) => payment.cardId === activeCard.id)
    : []
  const activeRates = activeCard
    ? rates.filter((rate) => rate.cardId === activeCard.id)
    : []
  const cardRows = activeCard
    ? buildCardScheduleRows({
        card: activeCard,
        purchases: activePurchases,
        rates: activeRates,
        actuals: activeActuals,
      })
    : []
  const hasCardTarget = activeReserveTargets.some((target) => target.kind === 'card')
  const hasDebtTarget = activeReserveTargets.some((target) => target.kind === 'debt')
  const cardReserveInfo = cardPeriodReserve({ ref, rows: cardRows, payments: activePayments })
  const cardReserveForPeriod = hasCardTarget ? 0 : cardReserveInfo.reserveCents
  const cardSummaryOutstanding = activeCard
    ? cardOutstanding(activePurchases, activePayments)
    : 0
  const debtsDueCents = hasDebtTarget ? 0 : personalDebtReserveForPeriod(debts, debtPayments, ref)
  const reserveAllocationsCents = reserveAllocationsForPeriod(
    reserveTargets,
    reserveAllocations,
    ref,
  )
  const outstandingDebts = debts
    .map((debt) => {
      const paid = sumCents(
        debtPayments
          .filter((payment) => payment.debtId === debt.id)
          .map((payment) => payment.amountCents),
      )
      return { debt, outstandingCents: Math.max(0, debt.initialAmountCents - paid) }
    })
    .filter((item) => item.outstandingCents > 0)
  const debtDueItems = (hasDebtTarget
    ? []
    : debts.filter((debt) => debt.dueDate && isDateInPayPeriodWindow(debt.dueDate, ref))
  )
    .map((debt) => {
      const paid = sumCents(
        debtPayments
          .filter((payment) => payment.debtId === debt.id)
          .map((payment) => payment.amountCents),
      )
      return { debt, outstandingCents: Math.max(0, debt.initialAmountCents - paid) }
    })
    .filter((item) => item.outstandingCents > 0)

  useEffect(() => {
    ensurePhase4Month(
      { year: ref.year, month: ref.month },
      { onError: () => undefined },
    )
  }, [ref.year, ref.month, ensurePhase4Month])

  const summary = useMemo(
    () =>
      summarizePayPeriod({
        ref,
        transactions,
        contributions,
        schedules,
        plan,
        cardReserveCents: cardReserveForPeriod,
        debtsDueCents,
        reserveAllocationsCents,
      }),
    [
      ref,
      transactions,
      contributions,
      schedules,
      plan,
      cardReserveForPeriod,
      debtsDueCents,
      reserveAllocationsCents,
    ],
  )

  const budgetRows = useMemo(
    () =>
      buildPeriodBudgetRows({
        ref,
        budgets,
        allocations,
        transactions,
        categories,
      }),
    [ref, budgets, allocations, transactions, categories],
  )

  const periodTransactions = transactions.filter((transaction) =>
    isSamePayPeriod(transactionPayPeriod(transaction), ref),
  )
  const pendingObligations = periodTransactions
    .filter((transaction) => transaction.type === 'expense' && transaction.status === 'pending')
    .sort((a, b) => (a.dueDate ?? a.date).localeCompare(b.dueDate ?? b.date))
  const categoryMap = new Map(categories.map((category) => [category.id, category]))
  const window = payPeriodWindow(ref)
  const availableBeforeSavings =
    summary.totalReceivedCents - summary.expensePaidCents - summary.committedCents
  const matchingSchedules = schedules.filter((schedule) => scheduleMatchesPeriod(schedule, ref))
  const expectedFromSchedules = sumCents(
    matchingSchedules.map((schedule) => schedule.amountCents),
  )

  const bucketSpending = useMemo(() => {
    let needs = 0
    let wants = 0
    for (const transaction of periodTransactions) {
      if (transaction.type !== 'expense' || transaction.status !== 'settled') continue
      const bucket = transaction.categoryId
        ? categoryMap.get(transaction.categoryId)?.bucket
        : null
      if (bucket === 'needs') needs += transaction.amountCents
      else if (bucket === 'wants') wants += transaction.amountCents
    }
    return { needs, wants }
  }, [periodTransactions, categories])

  const reference = buildReferenceDistribution(
    summary.expectedIncomeCents,
    settings,
    bucketSpending,
    summary.savingsCents,
  )

  const flowSegments = [
    { label: 'Gastado', value: summary.expensePaidCents, className: 'bg-expense' },
    { label: 'Obligaciones', value: summary.pendingObligationsCents, className: 'bg-warning' },
    { label: 'Reservas', value: summary.reserveAllocationsCents, className: 'bg-chart-2' },
    { label: 'Tarjeta', value: summary.cardReserveCents, className: 'bg-info' },
    { label: 'Deudas', value: summary.debtsDueCents, className: 'bg-chart-4' },
    { label: 'Ahorro', value: summary.savingsCents, className: 'bg-primary' },
    { label: 'Disponible', value: Math.max(0, summary.availableCents), className: 'bg-income/50' },
  ].filter((segment) => segment.value > 0)
  const flowTotal = Math.max(
    summary.totalReceivedCents,
    sumCents(flowSegments.map((segment) => segment.value)),
  )

  const changePeriod = (period: PayPeriod) => setRef({ ...ref, period })

  const handleGenerate = async () => {
    try {
      const next = addMonthsToPeriod({ year: ref.year, month: ref.month }, 1)
      let total = 0
      total += await generateMutation.mutateAsync({ year: ref.year, month: ref.month })
      total += await generateMutation.mutateAsync({ year: next.year, month: next.month })
      toast.success(
        total > 0
          ? `Se generaron ${total} obligaciones nuevas sin duplicar las existentes.`
          : 'No había obligaciones nuevas por generar.',
      )
    } catch (generationError) {
      toast.error(toErrorMessage(generationError))
    }
  }

  const moveObligation = (transaction: Transaction) => {
    const target: PayPeriod = ref.period === 'mid' ? 'end' : 'mid'
    moveMutation.mutate(
      {
        id: transaction.id,
        payPeriod: target,
        periodMonth: makeISODate(ref.year, ref.month, 1),
      },
      {
        onSuccess: () =>
          toast.success(
            target === 'mid'
              ? 'Obligación movida a la quincena del 15.'
              : 'Obligación movida al fin de mes.',
          ),
        onError: (mutationError) => toast.error(toErrorMessage(mutationError)),
      },
    )
  }

  if (loading) {
    return (
      <>
        <PageHeader
          title="Mis quincenas"
          description="Planifica cada pago, cubre obligaciones y decide cuánto ahorrar."
        />
        <LoadingBlock />
      </>
    )
  }

  if (error) {
    return (
      <>
        <PageHeader title="Mis quincenas" description="Planifica cada pago y sus obligaciones." />
        <ErrorState
          message={toErrorMessage(error)}
          onRetry={() => queries.forEach((query) => void query.refetch())}
        />
      </>
    )
  }

  return (
    <>
      <PageHeader
        title="Mis quincenas"
        description="Cada pago tiene su propio plan. Las obligaciones del fin de mes cubren los primeros 14 días del mes siguiente."
        actions={
          <>
            <Button variant="secondary" onClick={() => openQuickAdd('income')}>
              <ArrowDownLeft className="size-4" />
              Registrar ingreso
            </Button>
            <Button onClick={() => openQuickAdd('expense')}>
              <ArrowUpRight className="size-4" />
              Registrar gasto
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-2 rounded-2xl border border-border bg-surface/60 p-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="iconSm"
              onClick={() => setRef(previousPayPeriod(ref))}
              aria-label="Quincena anterior"
            >
              <ChevronLeft className="size-4" />
            </Button>
            <div className="px-1 text-center">
              <p className="text-sm font-medium">{payPeriodLabel(ref)}</p>
              <p className="text-[11px] text-subtle">
                {payPeriodMonthLabel(ref)} · vence {formatDateShort(window.end)}
              </p>
            </div>
            <Button
              variant="ghost"
              size="iconSm"
              onClick={() => setRef(nextPayPeriod(ref))}
              aria-label="Quincena siguiente"
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex rounded-lg border border-border bg-card p-0.5">
              <button
                type="button"
                onClick={() => changePeriod('mid')}
                className={cn(
                  'rounded-md px-2.5 py-1 text-[11px] font-medium',
                  ref.period === 'mid' ? 'bg-elevated text-foreground' : 'text-muted',
                )}
              >
                Día 15
              </button>
              <button
                type="button"
                onClick={() => changePeriod('end')}
                className={cn(
                  'rounded-md px-2.5 py-1 text-[11px] font-medium',
                  ref.period === 'end' ? 'bg-elevated text-foreground' : 'text-muted',
                )}
              >
                Fin de mes
              </button>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setRef(currentPayPeriod())}
              disabled={isSamePayPeriod(ref, currentPayPeriod())}
            >
              <CalendarDays className="size-3.5" />
              Quincena actual
            </Button>
          </div>
        </div>
      </PageHeader>

      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
          <StatCard
            label="Ingreso recibido"
            value={formatCOP(summary.totalReceivedCents)}
            icon={ArrowDownLeft}
            tone="income"
            hint={
              summary.loanIncomeCents > 0
                ? `Incluye préstamo ${formatCOP(summary.loanIncomeCents)}`
                : `Esperado ${formatCOP(summary.expectedIncomeCents)}`
            }
          />
          <StatCard
            label="Disponible"
            value={formatCOP(summary.availableCents)}
            icon={Wallet}
            tone={summary.availableCents >= 0 ? 'savings' : 'expense'}
            hint="Después de gastos, obligaciones, reservas y ahorro"
          />
          <StatCard
            label="Obligaciones"
            value={formatCOP(summary.pendingObligationsCents)}
            icon={Clock}
            tone="warning"
            hint={`${pendingObligations.length} pendientes`}
          />
          <StatCard
            label="Gastos realizados"
            value={formatCOP(summary.expensePaidCents)}
            icon={ArrowUpRight}
            tone="expense"
            hint="Pagos confirmados"
          />
          <StatCard
            label="Ahorro"
            value={formatCOP(summary.savingsCents)}
            icon={PiggyBank}
            tone="savings"
            hint={`Meta ${formatCOP(summary.plannedSavingsCents)}`}
          />
          <StatCard
            label="Comprometido"
            value={formatCOP(summary.committedCents)}
            icon={LockKeyhole}
            tone="info"
            hint={`Reservas ${formatCOP(summary.reserveAllocationsCents)} · Tarjeta ${formatCOP(summary.cardReserveCents)} · Deudas ${formatCOP(summary.debtsDueCents)}`}
          />
        </div>

        <Card className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-medium">Distribución de mi quincena</p>
              <p className="text-xs text-subtle">
                {formatCOP(summary.totalReceivedCents)} recibidos ·{' '}
                {formatCOP(summary.reservedCents)} reservados ·{' '}
                {formatCOP(summary.expensePaidCents)} pagados ·{' '}
                {formatCOP(summary.availableCents)} libres para gastos personales
              </p>
            </div>
            {summary.availableCents < 0 && (
              <Badge variant="expense">
                Faltan {formatCOP(Math.abs(summary.availableCents))}
              </Badge>
            )}
          </div>
          <div className="mt-3 flex h-2.5 w-full overflow-hidden rounded-full bg-elevated">
            {flowSegments.map((segment) => (
              <div
                key={segment.label}
                className={segment.className}
                style={{ width: `${flowTotal > 0 ? (segment.value / flowTotal) * 100 : 0}%` }}
                title={`${segment.label}: ${formatCOP(segment.value)}`}
              />
            ))}
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
            {flowSegments.map((segment) => (
              <span key={segment.label} className="inline-flex items-center gap-1.5">
                <span className={cn('size-2 rounded-full', segment.className)} />
                {segment.label} {formatCOP(segment.value)}
              </span>
            ))}
          </div>
        </Card>

        <div className="grid gap-4 xl:grid-cols-3">
          <div className="space-y-4 xl:col-span-2">
            <Card>
              <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
                <div>
                  <CardTitle>Obligaciones de la quincena</CardTitle>
                  <CardDescription>
                    Vencen entre {formatDateShort(window.start)} y {formatDateShort(window.end)}.
                    No se descuentan del banco hasta pagarlas.
                  </CardDescription>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleGenerate()}
                  disabled={generateMutation.isPending}
                >
                  {generateMutation.isPending ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Repeat className="size-3.5" />
                  )}
                  Generar obligaciones
                </Button>
              </CardHeader>
              <CardContent>
                {pendingObligations.length === 0 &&
                debtDueItems.length === 0 &&
                summary.cardReserveCents === 0 ? (
                  <EmptyState
                    icon={CalendarDays}
                    title="Sin obligaciones pendientes"
                    description="Genera las obligaciones recurrentes o revisa si ya pagaste todo este período."
                  />
                ) : (
                  <div className="divide-y divide-border/70">
                    {pendingObligations.map((transaction) => {
                      const category = transaction.categoryId
                        ? categoryMap.get(transaction.categoryId)
                        : undefined
                      const state = obligationState(transaction)
                      return (
                        <div
                          key={transaction.id}
                          className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="truncate text-sm font-medium">{transaction.name}</p>
                              <Badge variant={stateVariant(state)}>
                                {OBLIGATION_STATE_LABELS[state]}
                              </Badge>
                            </div>
                            <p className="text-xs text-subtle">
                              {category?.name ?? 'Sin categoría'} · vence{' '}
                              {formatDateShort(transaction.dueDate ?? transaction.date)}
                              {transaction.recurringExpenseId ? ' · recurrente' : ''}
                            </p>
                          </div>
                          <div className="flex items-center justify-between gap-2 sm:justify-end">
                            <p className="tabular text-sm font-semibold">
                              {formatCOP(transaction.expectedAmountCents ?? transaction.amountCents)}
                            </p>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => setPaymentTransaction(transaction)}
                            >
                              Pagar
                            </Button>
                            <Button
                              variant="ghost"
                              size="iconSm"
                              title="Mover a la otra quincena"
                              aria-label="Mover a la otra quincena"
                              onClick={() => moveObligation(transaction)}
                              disabled={moveMutation.isPending}
                            >
                              <ArrowLeftRight className="size-4" />
                            </Button>
                          </div>
                        </div>
                      )
                    })}

                    {debtDueItems.map(({ debt, outstandingCents }) => (
                      <div key={debt.id} className="flex items-center justify-between gap-3 py-3">
                        <div>
                          <p className="text-sm font-medium">Deuda personal · {debt.name}</p>
                          <p className="text-xs text-subtle">
                            Vence {debt.dueDate ? formatDateShort(debt.dueDate) : ''} · prioridad{' '}
                            {debt.priority}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <p className="tabular text-sm font-semibold">{formatCOP(outstandingCents)}</p>
                          <Button variant="ghost" size="sm" asChild>
                            <Link to="/deudas">Gestionar</Link>
                          </Button>
                        </div>
                      </div>
                    ))}

                    {summary.cardReserveCents > 0 && (
                      <div className="flex items-center justify-between gap-3 py-3">
                        <div>
                          <p className="text-sm font-medium">Cuotas de tarjeta de crédito</p>
                          <p className="text-xs text-subtle">
                            Reserva estimada para cuotas con vencimiento en esta quincena.
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <p className="tabular text-sm font-semibold">
                            {formatCOP(summary.cardReserveCents)}
                          </p>
                          <Button variant="ghost" size="sm" asChild>
                            <Link to="/tarjeta">Ver tarjeta</Link>
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
                <div>
                  <CardTitle>Presupuesto de la quincena</CardTitle>
                  <CardDescription>
                    Parte del presupuesto mensual asignada a este pago.
                  </CardDescription>
                </div>
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/presupuestos">Presupuestos mensuales</Link>
                </Button>
              </CardHeader>
              <CardContent>
                {budgetRows.length === 0 ? (
                  <EmptyState
                    icon={PiggyBank}
                    title="Aún no hay presupuestos este mes"
                    description="Crea presupuestos mensuales y luego reparte su monto entre las dos quincenas."
                    action={
                      <Button size="sm" asChild>
                        <Link to="/presupuestos">Crear presupuesto</Link>
                      </Button>
                    }
                  />
                ) : (
                  <div className="space-y-3">
                    {budgetRows.map((row) => {
                      const summaryAllocation = allocationSummary(
                        row.budgetId,
                        row.monthlyBudgetCents,
                        allocations,
                      )
                      return (
                        <div key={row.budgetId} className="rounded-xl border border-border bg-surface/40 p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span
                                className="size-2 rounded-full"
                                style={{ backgroundColor: row.color }}
                              />
                              <span className="text-sm font-medium">{row.categoryName}</span>
                              {summaryAllocation.overAllocated && (
                                <Badge variant="expense">Sobre-asignado</Badge>
                              )}
                            </div>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => setAllocationRow(row)}
                            >
                              Asignar
                            </Button>
                          </div>
                          <div className="mt-2 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                            <div>
                              <p className="text-subtle">Mensual</p>
                              <p className="tabular font-medium">{formatCOP(row.monthlyBudgetCents)}</p>
                            </div>
                            <div>
                              <p className="text-subtle">Asignado aquí</p>
                              <p className="tabular font-medium">{formatCOP(row.allocatedCents)}</p>
                            </div>
                            <div>
                              <p className="text-subtle">Gastado</p>
                              <p className="tabular font-medium text-expense">{formatCOP(row.spentCents)}</p>
                            </div>
                            <div>
                              <p className="text-subtle">Restante</p>
                              <p
                                className={cn(
                                  'tabular font-medium',
                                  row.remainingCents < 0 ? 'text-expense' : 'text-income',
                                )}
                              >
                                {formatCOP(row.remainingCents)}
                              </p>
                            </div>
                          </div>
                          <Progress
                            value={row.usedPct}
                            className="mt-2"
                            barClassName={
                              row.level === 'ok'
                                ? 'bg-primary'
                                : row.level === 'warning'
                                  ? 'bg-warning'
                                  : 'bg-expense'
                            }
                          />
                        </div>
                      )
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="space-y-4">
            <Card>
              <CardHeader className="flex-row items-start justify-between gap-2">
                <div>
                  <CardTitle>Plan de la quincena</CardTitle>
                  <CardDescription>Primero obligaciones; después el ahorro.</CardDescription>
                </div>
                <Button variant="ghost" size="sm" onClick={() => setPlanDialogOpen(true)}>
                  Editar
                </Button>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="flex justify-between gap-2">
                  <span className="text-muted">Ingreso esperado</span>
                  <span className="tabular font-medium">{formatCOP(summary.expectedIncomeCents)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted">Recibido</span>
                  <span className="tabular font-medium">{formatCOP(summary.totalReceivedCents)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted">Reservas de esta quincena</span>
                  <span className="tabular font-medium">{formatCOP(summary.reserveAllocationsCents)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted">Disponible antes de ahorro</span>
                  <span
                    className={cn(
                      'tabular font-medium',
                      availableBeforeSavings < 0 ? 'text-expense' : 'text-foreground',
                    )}
                  >
                    {formatCOP(availableBeforeSavings)}
                  </span>
                </div>
                <div className="flex justify-between gap-2 border-t border-border/70 pt-2">
                  <span className="text-muted">Meta de ahorro</span>
                  <span className="tabular font-medium">{formatCOP(summary.plannedSavingsCents)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted">Aportes registrados</span>
                  <span className="tabular font-medium text-primary">{formatCOP(summary.savingsCents)}</span>
                </div>
                {summary.plannedSavingsCents > availableBeforeSavings && (
                  <p className="rounded-lg border border-warning/30 bg-warning/[0.06] p-2 text-[11px] leading-relaxed text-warning">
                    Tu meta de ahorro supera lo disponible antes de ahorrar. Ajusta obligaciones o
                    reduce la meta.
                  </p>
                )}
              </CardContent>
            </Card>

            {phase3Ready && (
              <Card>
                <CardHeader className="flex-row items-start justify-between gap-2">
                  <div>
                    <CardTitle>Reservas para pagos futuros</CardTitle>
                    <CardDescription>Aparta desde esta quincena para una cuota o deuda.</CardDescription>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setReserveTargetDialogOpen(true)}
                  >
                    <Plus className="size-3.5" />
                    Nueva
                  </Button>
                </CardHeader>
                <CardContent>
                  {reserveProgress.length === 0 ? (
                    <EmptyState
                      icon={Target}
                      title="Sin reservas"
                      description="Crea una reserva y asígnale un monto desde esta quincena."
                      action={
                        <Button size="sm" onClick={() => setReserveTargetDialogOpen(true)}>
                          <Plus className="size-3.5" />
                          Crear reserva
                        </Button>
                      }
                    />
                  ) : (
                    <div className="space-y-3">
                      {reserveProgress.map((row) => {
                        const thisPeriodAllocation = row.allocations.find(
                          (allocation) =>
                            allocation.period === ref.period &&
                            allocation.periodMonth === makeISODate(ref.year, ref.month, 1),
                        )
                        return (
                          <div
                            key={row.target.id}
                            className="rounded-xl border border-border bg-surface/40 p-3"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium">{row.target.name}</p>
                                <p className="text-[11px] text-subtle">
                                  Reservado {formatCOP(row.reservedCents)} de{' '}
                                  {formatCOP(row.target.targetAmountCents)}
                                </p>
                              </div>
                              <Badge variant={row.remainingCents === 0 ? 'income' : 'outline'}>
                                {row.remainingCents === 0 ? 'Completa' : 'En curso'}
                              </Badge>
                            </div>
                            <Progress
                              value={row.progressPct}
                              className="mt-2"
                              barClassName={row.remainingCents === 0 ? 'bg-income' : 'bg-primary'}
                            />
                            <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
                              <span className="text-subtle">
                                Esta quincena {formatCOP(thisPeriodAllocation?.amountCents ?? 0)} ·
                                Falta {formatCOP(row.remainingCents)}
                              </span>
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => setAllocatingTarget(row.target)}
                              >
                                {thisPeriodAllocation ? 'Editar' : 'Asignar'}
                              </Button>
                            </div>
                          </div>
                        )
                      })}
                      <Button variant="ghost" size="sm" asChild className="w-full">
                        <Link to="/reservas">Ver todas las reservas</Link>
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader className="flex-row items-start justify-between gap-2">
                <div>
                  <CardTitle>Ingresos planificados</CardTitle>
                  <CardDescription>No son dinero recibido hasta confirmarlos.</CardDescription>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setEditingSchedule(null)
                    setScheduleDialogOpen(true)
                  }}
                >
                  <Plus className="size-3.5" />
                  Añadir
                </Button>
              </CardHeader>
              <CardContent>
                {schedules.length === 0 ? (
                  <EmptyState
                    icon={ArrowDownLeft}
                    title="Sin ingresos planificados"
                    description="Configura tu salario del día 15 y el de fin de mes."
                    action={
                      <Button
                        size="sm"
                        onClick={() => {
                          setEditingSchedule(null)
                          setScheduleDialogOpen(true)
                        }}
                      >
                        Crear ingreso
                      </Button>
                    }
                  />
                ) : (
                  <div className="divide-y divide-border/70">
                    {schedules.map((schedule) => {
                      const matches = scheduleMatchesPeriod(schedule, ref)
                      return (
                        <div key={schedule.id} className="flex items-center gap-2 py-2.5">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">{schedule.name}</p>
                            <p className="text-[11px] text-subtle">
                              {schedule.dayRule === 'day_15' ? 'Día 15' : 'Último día'} ·{' '}
                              {schedule.isActive ? 'activo' : 'pausado'}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="tabular text-sm font-medium">{formatCOP(schedule.amountCents)}</p>
                            {matches && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-6 px-1 text-[11px] text-primary"
                                onClick={() => setIncomeDraft(schedule)}
                              >
                                Recibir
                              </Button>
                            )}
                          </div>
                          <Button
                            variant="ghost"
                            size="iconSm"
                            aria-label="Editar ingreso planificado"
                            onClick={() => {
                              setEditingSchedule(schedule)
                              setScheduleDialogOpen(true)
                            }}
                          >
                            <Pencil className="size-4" />
                          </Button>
                        </div>
                      )
                    })}
                  </div>
                )}
                <p className="mt-3 text-[11px] text-subtle">
                  Esperado en esta quincena: {formatCOP(expectedFromSchedules)}.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Compromisos externos</CardTitle>
                <CardDescription>Tarjeta y deudas personales.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {activeCard ? (
                  <Link
                    to="/tarjeta"
                    className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface/50 p-2.5 transition-colors hover:border-border-strong"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <CreditCard className="size-3.5 shrink-0 text-primary" />
                      <span className="truncate">{activeCard.name}</span>
                    </span>
                    <span className="tabular font-medium">{formatCOP(cardSummaryOutstanding)}</span>
                  </Link>
                ) : (
                  <p className="text-subtle">Sin tarjeta registrada.</p>
                )}
                <div className="flex justify-between gap-2 rounded-lg border border-border bg-surface/50 p-2.5">
                  <span className="text-subtle">Reserva automática de tarjeta</span>
                  <span className="tabular font-medium">{formatCOP(summary.cardReserveCents)}</span>
                </div>
                <div className="flex justify-between gap-2 rounded-lg border border-border bg-surface/50 p-2.5">
                  <span className="text-subtle">Reserva automática de deudas</span>
                  <span className="tabular font-medium">{formatCOP(debtsDueCents)}</span>
                </div>
                {outstandingDebts.length > 0 ? (
                  <div className="space-y-1.5 pt-1">
                    <p className="text-[11px] uppercase tracking-wide text-subtle">
                      Deudas personales pendientes
                    </p>
                    {outstandingDebts.map(({ debt, outstandingCents }) => (
                      <Link
                        key={debt.id}
                        to="/deudas"
                        className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface/50 p-2.5 transition-colors hover:border-border-strong"
                      >
                        <span className="min-w-0 truncate">{debt.name}</span>
                        <span className="tabular font-medium">{formatCOP(outstandingCents)}</span>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="pt-1 text-subtle">Sin deudas personales pendientes.</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row items-start justify-between gap-2">
                <div>
                  <CardTitle>Distribución de referencia</CardTitle>
                  <CardDescription>Configurable; no es obligatoria.</CardDescription>
                </div>
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/presupuestos">Ajustar</Link>
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
                {reference.map((row) => (
                  <div key={row.key} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium">
                        {row.label}{' '}
                        <span className="text-subtle">{formatPercent(row.targetPct)}</span>
                      </span>
                      <span className="tabular text-muted">
                        {formatCOP(row.actualCents)} / {formatCOP(row.targetCents)}
                      </span>
                    </div>
                    <Progress
                      value={row.usedPct}
                      barClassName={row.key === 'savings' ? 'bg-primary' : row.level === 'ok' ? 'bg-info' : 'bg-warning'}
                    />
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      <IncomeScheduleDialog
        open={scheduleDialogOpen}
        onOpenChange={setScheduleDialogOpen}
        schedule={editingSchedule}
      />

      <TransactionFormDialog
        open={incomeDraft !== null}
        onOpenChange={(open) => !open && setIncomeDraft(null)}
        type="income"
        initialValues={
          incomeDraft
            ? {
                date: payPeriodPayDate(ref),
                amountCents: incomeDraft.amountCents,
                categoryId: incomeDraft.categoryId,
                accountId: incomeDraft.accountId,
              }
            : undefined
        }
      />

      <PeriodPlanDialog
        open={planDialogOpen}
        onOpenChange={setPlanDialogOpen}
        ref={ref}
        plan={plan ?? null}
        availableBeforeSavingsCents={availableBeforeSavings}
        label={payPeriodLabel(ref)}
      />

      <BudgetAllocationDialog
        open={allocationRow !== null}
        onOpenChange={(open) => !open && setAllocationRow(null)}
        ref={ref}
        row={allocationRow}
        allocations={allocations}
      />

      <ObligationPaymentDialog
        open={paymentTransaction !== null}
        onOpenChange={(open) => !open && setPaymentTransaction(null)}
        transaction={paymentTransaction}
      />

      <ReserveTargetDialog
        open={reserveTargetDialogOpen}
        onOpenChange={setReserveTargetDialogOpen}
      />

      <ReserveAllocationDialog
        open={allocatingTarget !== null}
        onOpenChange={(open) => !open && setAllocatingTarget(null)}
        target={allocatingTarget}
        allocations={reserveAllocations}
        defaultRef={ref}
      />
    </>
  )
}
