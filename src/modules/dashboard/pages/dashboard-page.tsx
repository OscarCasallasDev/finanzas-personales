import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  CreditCard,
  HandCoins,
  PiggyBank,
  Plus,
  Wallet,
  Zap,
} from 'lucide-react'
import { useQuickAdd } from '@/components/layout/app-shell'
import { PageHeader } from '@/components/shared/page-header'
import { PeriodSelector } from '@/components/shared/period-selector'
import { SeedInitialDataCard } from '@/components/shared/seed-initial-data'
import { StatCard } from '@/components/shared/stat-card'
import { EmptyState, ErrorState, LoadingCards } from '@/components/shared/states'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { useAccounts } from '@/hooks/use-accounts'
import { useBudgetSettings } from '@/hooks/use-budgets'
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
import { usePeriod } from '@/hooks/use-period'
import { useSavingsContributions } from '@/hooks/use-savings'
import { useTransactions } from '@/hooks/use-transactions'
import {
  categoryBreakdown,
  buildDebtProgress,
  netWorth,
} from '@/domain/financial'
import {
  currentPayPeriod,
  isSamePayPeriod,
  payPeriodLabel,
  payPeriodMonthLabel,
  payPeriodsForMonth,
  personalDebtReserveForPeriod,
  summarizeMonth,
  summarizePayPeriod,
  transactionPayPeriod,
} from '@/domain/pay-periods'
import {
  buildCardScheduleRows,
  buildCardSummary,
  cardOutstanding,
  cardPeriodReserve,
} from '@/domain/credit-card'
import { formatDateShort, todayISO } from '@/lib/dates'
import { formatCOP, formatPercent, sumCents } from '@/lib/money'
import { cn, toErrorMessage } from '@/lib/utils'
import { ExpenseCategoryChart } from '../components/dashboard-charts'

type UpcomingItem = {
  id: string
  date: string
  name: string
  amountCents: number
  kind: 'expense' | 'card' | 'debt'
  link: string
}

const UPCOMING_KIND_LABELS = {
  expense: 'Obligación',
  card: 'Tarjeta',
  debt: 'Deuda',
} as const

export function DashboardPage() {
  const { period } = usePeriod()
  const { openQuickAdd } = useQuickAdd()
  const transactionsQuery = useTransactions()
  const accountsQuery = useAccounts()
  const categoriesQuery = useCategories()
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
  const settingsQuery = useBudgetSettings()

  const queries = [
    transactionsQuery,
    accountsQuery,
    categoriesQuery,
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
    settingsQuery,
  ]
  const loading = queries.some((query) => query.isPending)
  const error = queries.find((query) => query.error)?.error

  const transactions = transactionsQuery.data ?? []
  const accounts = accountsQuery.data ?? []
  const categories = categoriesQuery.data ?? []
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

  const activeCards = cards.filter((card) => card.isActive)
  const activeCardIds = new Set(activeCards.map((card) => card.id))
  const activePurchases = purchases.filter((purchase) => activeCardIds.has(purchase.cardId))
  const activeCardPayments = cardPayments.filter((payment) => activeCardIds.has(payment.cardId))
  const activeActuals = actuals.filter((actual) =>
    activePurchases.some((purchase) => purchase.id === actual.purchaseId),
  )
  const cardRows = useMemo(
    () =>
      activeCards.flatMap((card) => {
        const cardPurchases = activePurchases.filter((purchase) => purchase.cardId === card.id)
        return buildCardScheduleRows({
          card,
          purchases: cardPurchases,
          rates: rates.filter((rate) => rate.cardId === card.id),
          actuals: activeActuals.filter((actual) =>
            cardPurchases.some((purchase) => purchase.id === actual.purchaseId),
          ),
        })
      }),
    [activeCards, activePurchases, activeActuals, rates],
  )

  const currentRef = currentPayPeriod()
  const currentCardReserve = cardPeriodReserve({
    ref: currentRef,
    rows: cardRows,
    payments: activeCardPayments,
  }).reserveCents
  const currentDebtDue = personalDebtReserveForPeriod(debts, debtPayments, currentRef)
  const currentPlan = plans.find(
    (plan) =>
      plan.period === currentRef.period &&
      plan.periodMonth ===
        `${currentRef.year}-${String(currentRef.month).padStart(2, '0')}-01`,
  )
  const currentSummary = summarizePayPeriod({
    ref: currentRef,
    transactions,
    contributions,
    schedules,
    plan: currentPlan ?? null,
    cardReserveCents: currentCardReserve,
    debtsDueCents: currentDebtDue,
  })

  const monthPeriods = payPeriodsForMonth(period.year, period.month)
  const cardReserveByPeriod = {
    mid: cardPeriodReserve({
      ref: monthPeriods[0],
      rows: cardRows,
      payments: activeCardPayments,
    }).reserveCents,
    end: cardPeriodReserve({
      ref: monthPeriods[1],
      rows: cardRows,
      payments: activeCardPayments,
    }).reserveCents,
  }
  const debtsDueByPeriod = {
    mid: personalDebtReserveForPeriod(debts, debtPayments, monthPeriods[0]),
    end: personalDebtReserveForPeriod(debts, debtPayments, monthPeriods[1]),
  }
  const monthSummary = summarizeMonth({
    year: period.year,
    month: period.month,
    transactions,
    contributions,
    schedules,
    plans,
    cardReserveByPeriod,
    debtsDueByPeriod,
  })

  const debtProgress = buildDebtProgress(debts, debtPayments)
  const personalOutstanding = sumCents(debtProgress.map((row) => row.outstandingCents))
  const cardsOutstanding = sumCents(
    activeCards.map((card) =>
      cardOutstanding(
        activePurchases.filter((purchase) => purchase.cardId === card.id),
        activeCardPayments.filter((payment) => payment.cardId === card.id),
      ),
    ),
  )
  const debtsPending = personalOutstanding + cardsOutstanding
  const totalInAccounts = netWorth(accounts, transactions)
  const featuredCard = activeCards[0] ?? null
  const featuredCardSummary = featuredCard
    ? buildCardSummary({
        card: featuredCard,
        purchases: activePurchases.filter((purchase) => purchase.cardId === featuredCard.id),
        rates: rates.filter((rate) => rate.cardId === featuredCard.id),
        actuals: activeActuals.filter((actual) =>
          activePurchases.some((purchase) => purchase.id === actual.purchaseId),
        ),
        payments: activeCardPayments.filter((payment) => payment.cardId === featuredCard.id),
        today: todayISO(),
      })
    : null

  const monthExpenses = transactions.filter(
    (transaction) =>
      transaction.type === 'expense' &&
      transaction.status === 'settled' &&
      monthPeriods.some((ref) =>
        isSamePayPeriod(transactionPayPeriod(transaction), ref),
      ),
  )
  const categoryData = categoryBreakdown(monthExpenses, categories, 'expense')

  const upcoming: UpcomingItem[] = [
    ...transactions
      .filter((transaction) => transaction.type === 'expense' && transaction.status === 'pending')
      .map((transaction) => ({
        id: `tx-${transaction.id}`,
        date: transaction.dueDate ?? transaction.date,
        name: transaction.name,
        amountCents: transaction.expectedAmountCents ?? transaction.amountCents,
        kind: 'expense' as const,
        link: '/gastos',
      })),
    ...cardRows
      .filter((row) => row.dueDate && !row.isPaid)
      .map((row) => ({
        id: `card-${row.purchaseId}-${row.installmentNumber}`,
        date: row.dueDate as string,
        name: `Cuota tarjeta · ${row.purchaseName}`,
        amountCents: row.actualTotalCents ?? row.projectedPaymentCents,
        kind: 'card' as const,
        link: '/tarjeta',
      })),
    ...debtProgress
      .filter((row) => !row.isPaid && row.debt.dueDate)
      .map((row) => ({
        id: `debt-${row.debt.id}`,
        date: row.debt.dueDate as string,
        name: `Deuda · ${row.debt.name}`,
        amountCents: row.outstandingCents,
        kind: 'debt' as const,
        link: '/deudas',
      })),
  ]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 6)

  if (loading) {
    return (
      <>
        <PageHeader
          title="Dashboard"
          description="Tu situación financiera, primero lo importante."
          actions={<PeriodSelector />}
        />
        <div className="space-y-4">
          <LoadingCards count={6} />
          <div className="grid gap-4 xl:grid-cols-3">
            <div className="h-64 rounded-2xl border border-border bg-card xl:col-span-2" />
            <div className="h-64 rounded-2xl border border-border bg-card" />
          </div>
        </div>
      </>
    )
  }

  if (error) {
    return (
      <>
        <PageHeader title="Dashboard" description="Tu situación financiera." />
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
        title="Dashboard"
        description={`Resumen de ${period.year} en pagos quincenales. Primero obligaciones; después decisiones.`}
        actions={
          <>
            <PeriodSelector />
            <Button variant="secondary" asChild>
              <Link to="/quincenas">
                <CalendarClock className="size-4" />
                Mis quincenas
              </Link>
            </Button>
            <Button onClick={() => openQuickAdd('expense')}>
              <Plus className="size-4" />
              Registrar
            </Button>
          </>
        }
      />

      <div className="space-y-4">
        <SeedInitialDataCard compact hideWhenSeeded />

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
          <StatCard
            label="Recibido en el mes"
            value={formatCOP(monthSummary.incomeReceivedCents)}
            icon={ArrowDownLeft}
            tone="income"
            hint={`Esperado ${formatCOP(monthSummary.expectedIncomeCents)}`}
          />
          <StatCard
            label="Gastado"
            value={formatCOP(monthSummary.expensePaidCents)}
            icon={ArrowUpRight}
            tone="expense"
            hint={`Pendiente ${formatCOP(monthSummary.pendingObligationsCents)}`}
          />
          <StatCard
            label="Disponible"
            value={formatCOP(monthSummary.availableCents)}
            icon={Wallet}
            tone={monthSummary.availableCents >= 0 ? 'savings' : 'expense'}
            hint="Después de obligaciones y ahorro"
          />
          <StatCard
            label="Reservado"
            value={formatCOP(monthSummary.reservedCents)}
            icon={HandCoins}
            tone="info"
            hint="Obligaciones + ahorro"
          />
          <StatCard
            label="Ahorro"
            value={formatCOP(monthSummary.savingsCents)}
            icon={PiggyBank}
            tone="savings"
            hint={`Meta ${formatCOP(monthSummary.plannedSavingsCents)}`}
          />
          <StatCard
            label="Deudas pendientes"
            value={formatCOP(debtsPending)}
            icon={CreditCard}
            tone="warning"
            hint={`Personal ${formatCOP(personalOutstanding)} · Tarjeta ${formatCOP(cardsOutstanding)}`}
          />
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-border bg-surface/50 px-4 py-2.5 text-[11px] text-subtle">
          <span>
            En cuentas activas: <strong className="text-muted">{formatCOP(totalInAccounts)}</strong>
          </span>
          <span>
            Movimientos del mes: <strong className="text-muted">{monthSummary.transactionCount}</strong>
          </span>
          <span>
            Quincena actual: <strong className="text-muted">{payPeriodLabel(currentRef)}</strong>
          </span>
        </div>

        <div className="grid gap-4 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle>Quincena en curso</CardTitle>
                <CardDescription>{payPeriodMonthLabel(currentRef)}</CardDescription>
              </div>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/quincenas">Ver plan completo</Link>
              </Button>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                <div>
                  <p className="text-[11px] uppercase tracking-wide text-subtle">Ingreso</p>
                  <p className="tabular text-sm font-semibold text-income">
                    {formatCOP(currentSummary.incomeReceivedCents)}
                  </p>
                  <p className="text-[10px] text-subtle">
                    Esperado {formatCOP(currentSummary.expectedIncomeCents)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wide text-subtle">Obligaciones</p>
                  <p className="tabular text-sm font-semibold text-warning">
                    {formatCOP(currentSummary.pendingObligationsCents)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wide text-subtle">Gastos</p>
                  <p className="tabular text-sm font-semibold text-expense">
                    {formatCOP(currentSummary.expensePaidCents)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wide text-subtle">Ahorro</p>
                  <p className="tabular text-sm font-semibold text-primary">
                    {formatCOP(currentSummary.savingsCents)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wide text-subtle">Disponible</p>
                  <p
                    className={cn(
                      'tabular text-sm font-semibold',
                      currentSummary.availableCents < 0 ? 'text-expense' : 'text-foreground',
                    )}
                  >
                    {formatCOP(currentSummary.availableCents)}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2 border-t border-border/70 pt-3 text-[11px] text-subtle">
                <Badge variant="outline">Tarjeta {formatCOP(currentSummary.cardReserveCents)}</Badge>
                <Badge variant="outline">Deudas {formatCOP(currentSummary.debtsDueCents)}</Badge>
                {currentSummary.plannedSavingsCents > 0 && (
                  <Badge variant="default">Meta ahorro {formatCOP(currentSummary.plannedSavingsCents)}</Badge>
                )}
                {currentSummary.availableCents < 0 && (
                  <Badge variant="expense">Faltan {formatCOP(Math.abs(currentSummary.availableCents))}</Badge>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-start justify-between gap-2">
              <div>
                <CardTitle>Control de tarjeta</CardTitle>
                <CardDescription>
                  {featuredCard ? featuredCard.name : 'Sin tarjeta registrada'}
                </CardDescription>
              </div>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/tarjeta">Ver</Link>
              </Button>
            </CardHeader>
            <CardContent>
              {featuredCard && featuredCardSummary ? (
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between gap-2">
                    <span className="text-muted">Capital pendiente</span>
                    <span className="tabular font-medium">
                      {formatCOP(featuredCardSummary.outstandingCents)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted">Próxima cuota</span>
                    <span className="tabular font-medium">
                      {formatCOP(featuredCardSummary.nextAmountCents)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted">Vence</span>
                    <span className="text-muted">
                      {featuredCardSummary.nextDueDate
                        ? formatDateShort(featuredCardSummary.nextDueDate)
                        : 'Por confirmar'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted">Interés estimado restante</span>
                    <span className="tabular font-medium">
                      {formatCOP(featuredCardSummary.estimatedInterestRemainingCents)}
                    </span>
                  </div>
                  <div className="mt-2">
                    <div className="flex justify-between text-[11px] text-subtle">
                      <span>Progreso de pago</span>
                      <span>{formatPercent(featuredCardSummary.progressPct, 1)}</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-elevated">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${Math.min(100, featuredCardSummary.progressPct)}%` }}
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <EmptyState
                  icon={CreditCard}
                  title="Sin tarjeta"
                  description="Registra compras y pagos de tarjeta para ver su control aquí."
                  action={
                    <Button size="sm" variant="secondary" asChild>
                      <Link to="/tarjeta">Configurar tarjeta</Link>
                    </Button>
                  }
                />
              )}
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-4 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader>
              <CardTitle>Gastos por categoría</CardTitle>
              <CardDescription>
                Gastos pagados de las dos quincenas de {period.year}.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {categoryData.length === 0 ? (
                <EmptyState
                  icon={ArrowUpRight}
                  title="Sin gastos pagados este mes"
                  description="Registra un gasto o cambia el período."
                  action={
                    <Button size="sm" onClick={() => openQuickAdd('expense')}>
                      Registrar gasto
                    </Button>
                  }
                />
              ) : (
                <ExpenseCategoryChart data={categoryData} />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Próximos pagos</CardTitle>
              <CardDescription>Obligaciones, tarjeta y deudas con fecha.</CardDescription>
            </CardHeader>
            <CardContent>
              {upcoming.length === 0 ? (
                <p className="py-6 text-center text-sm text-subtle">
                  No hay pagos pendientes con fecha.
                </p>
              ) : (
                <div className="divide-y divide-border/70">
                  {upcoming.map((item) => (
                    <Link
                      key={item.id}
                      to={item.link}
                      className="flex items-center gap-2 py-2.5 text-sm transition-colors hover:text-primary"
                    >
                      <span
                        className={cn(
                          'size-2 shrink-0 rounded-full',
                          item.kind === 'expense'
                            ? 'bg-warning'
                            : item.kind === 'card'
                              ? 'bg-info'
                              : 'bg-expense',
                        )}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{item.name}</span>
                        <span className="text-[11px] text-subtle">
                          {UPCOMING_KIND_LABELS[item.kind]} · {formatDateShort(item.date)}
                        </span>
                      </span>
                      <span className="tabular text-xs font-medium">
                        {formatCOP(item.amountCents)}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Acciones rápidas</CardTitle>
            <CardDescription>Registra sin entrar a cada módulo.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              <Button variant="secondary" onClick={() => openQuickAdd('income')}>
                <ArrowDownLeft className="size-4 text-income" />
                Ingreso
              </Button>
              <Button variant="secondary" onClick={() => openQuickAdd('expense')}>
                <ArrowUpRight className="size-4 text-expense" />
                Gasto
              </Button>
              <Button variant="secondary" onClick={() => openQuickAdd('expense')}>
                <Zap className="size-4 text-warning" />
                Gasto rápido
              </Button>
              <Button variant="secondary" asChild>
                <Link to="/tarjeta">
                  <CreditCard className="size-4 text-info" />
                  Pagar tarjeta
                </Link>
              </Button>
              <Button variant="secondary" asChild>
                <Link to="/deudas">
                  <HandCoins className="size-4 text-expense" />
                  Deudas
                </Link>
              </Button>
              <Button variant="secondary" asChild>
                <Link to="/ahorros">
                  <PiggyBank className="size-4 text-primary" />
                  Ahorro
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  )
}
