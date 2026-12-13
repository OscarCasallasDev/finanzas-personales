import { Link } from 'react-router-dom'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Clock,
  Landmark,
  Percent,
  PiggyBank,
  Plus,
  Receipt,
  Scale,
  Wallet,
} from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { PeriodSelector } from '@/components/shared/period-selector'
import { StatCard } from '@/components/shared/stat-card'
import { EmptyState, ErrorState, LoadingCards } from '@/components/shared/states'
import { TransactionListItem } from '@/components/shared/transaction-list-item'
import { useQuickAdd } from '@/components/layout/app-shell'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Skeleton } from '@/components/ui/progress'
import { cn } from '@/lib/utils'
import { useAccounts } from '@/hooks/use-accounts'
import { useCategories } from '@/hooks/use-categories'
import { usePeriod } from '@/hooks/use-period'
import { useSavingsContributions } from '@/hooks/use-savings'
import { useTransactions } from '@/hooks/use-transactions'
import {
  categoryBreakdown,
  computeAccountBalances,
  expenseKindSummary,
  filterByPeriod,
  monthlySeries,
  netWorth,
  percentageChange,
  previousPeriod,
  sortTransactionsDesc,
  summarizePeriod,
  upcomingPendingExpenses,
} from '@/domain/financial'
import { formatDateShort, periodLabel } from '@/lib/dates'
import { formatCOP, formatPercent, sumCents } from '@/lib/money'
import { toErrorMessage } from '@/lib/utils'
import {
  ChartCardBadge,
  ExpenseCategoryChart,
  IncomeExpenseChart,
  MonthlyEvolutionChart,
  SavingsEvolutionChart,
} from '../components/dashboard-charts'

export function DashboardPage() {
  const { period } = usePeriod()
  const { openQuickAdd } = useQuickAdd()
  const transactionsQuery = useTransactions()
  const accountsQuery = useAccounts()
  const categoriesQuery = useCategories()
  const contributionsQuery = useSavingsContributions()

  const loading =
    transactionsQuery.isPending ||
    accountsQuery.isPending ||
    categoriesQuery.isPending ||
    contributionsQuery.isPending

  const error =
    transactionsQuery.error ?? accountsQuery.error ?? categoriesQuery.error ?? contributionsQuery.error

  if (loading) {
    return (
      <>
        <PageHeader
          title="Dashboard"
          description="Resumen de tu situación financiera."
          actions={<PeriodSelector />}
        />
        <div className="space-y-4">
          <LoadingCards count={6} />
          <div className="grid gap-4 xl:grid-cols-3">
            <Skeleton className="h-[320px] xl:col-span-2" />
            <Skeleton className="h-[320px]" />
          </div>
        </div>
      </>
    )
  }

  if (error) {
    return (
      <>
        <PageHeader title="Dashboard" description="Resumen de tu situación financiera." />
        <ErrorState
          message={toErrorMessage(error)}
          onRetry={() => {
            void transactionsQuery.refetch()
            void accountsQuery.refetch()
            void categoriesQuery.refetch()
            void contributionsQuery.refetch()
          }}
        />
      </>
    )
  }

  const transactions = transactionsQuery.data ?? []
  const accounts = accountsQuery.data ?? []
  const categories = categoriesQuery.data ?? []
  const contributions = contributionsQuery.data ?? []

  const summary = summarizePeriod(transactions, contributions, period)
  const previous = summarizePeriod(transactions, contributions, previousPeriod(period))
  const series = monthlySeries(period.year, transactions, contributions)
  const periodTransactions = sortTransactionsDesc(filterByPeriod(transactions, period))
  const expenseByCategory = categoryBreakdown(periodTransactions, categories, 'expense')
  const recent = periodTransactions.slice(0, 6)
  const pending = upcomingPendingExpenses(transactions, period)
  const kindSummary = expenseKindSummary(transactions, period)
  const balances = computeAccountBalances(accounts, transactions)
  const totalNetWorth = netWorth(accounts, transactions)
  const activeAccounts = accounts
    .filter((account) => account.isActive)
    .sort((a, b) => (balances.get(b.id) ?? 0) - (balances.get(a.id) ?? 0))
  const categoryMap = new Map(categories.map((category) => [category.id, category]))
  const accountMap = new Map(accounts.map((account) => [account.id, account]))
  const upcomingDue = pending[0]

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={`Resumen de ${periodLabel(period).toLowerCase()} · todos los valores están en pesos colombianos.`}
        actions={
          <>
            <PeriodSelector />
            <Button onClick={() => openQuickAdd('expense')}>
              <Plus className="size-4" />
              Registrar
            </Button>
          </>
        }
      />

      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
          <StatCard
            label="Ingresos"
            value={formatCOP(summary.incomeCents)}
            icon={ArrowDownLeft}
            tone="income"
            trend={percentageChange(summary.incomeCents, previous.incomeCents)}
            hint={
              summary.pendingIncomeCents > 0
                ? `Esperados: ${formatCOP(summary.pendingIncomeCents)}`
                : 'Recibidos en el período'
            }
          />
          <StatCard
            label="Gastos"
            value={formatCOP(summary.expenseCents)}
            icon={ArrowUpRight}
            tone="expense"
            trend={percentageChange(summary.expenseCents, previous.expenseCents)}
            invertTrend
            hint={
              summary.pendingExpenseCents > 0
                ? `Pendientes: ${formatCOP(summary.pendingExpenseCents)}`
                : `Fijos ${formatCOP(kindSummary.fixedCents)}`
            }
          />
          <StatCard
            label="Balance del período"
            value={formatCOP(summary.balanceCents)}
            icon={Scale}
            tone={summary.balanceCents >= 0 ? 'savings' : 'expense'}
            hint="Ingresos recibidos − gastos pagados"
          />
          <StatCard
            label="Ahorro del período"
            value={formatCOP(summary.savingsCents)}
            icon={PiggyBank}
            tone="savings"
            trend={percentageChange(summary.savingsCents, previous.savingsCents)}
            hint="Aportes a metas"
          />
          <StatCard
            label="Gastos pendientes"
            value={formatCOP(summary.pendingExpenseCents)}
            icon={Clock}
            tone="warning"
            hint={`${pending.length} ${pending.length === 1 ? 'obligación' : 'obligaciones'} por pagar`}
          />
          <StatCard
            label="% de ahorro"
            value={formatPercent(summary.savingsRatePct, 1)}
            icon={Percent}
            tone="info"
            hint="Ahorro ÷ ingresos recibidos"
          />
        </div>

        {transactions.length === 0 && (
          <Card className="border-primary/20 bg-primary/[0.03] p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="text-sm font-semibold">Tu espacio está listo</p>
                <p className="max-w-2xl text-sm text-muted">
                  Ajusta el saldo inicial de tus cuentas y registra tu primer ingreso o gasto.
                  Los indicadores se calcularán automáticamente con datos reales.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" asChild>
                  <Link to="/cuentas">
                    <Wallet className="size-3.5" />
                    Revisar cuentas
                  </Link>
                </Button>
                <Button size="sm" onClick={() => openQuickAdd('income')}>
                  <Plus className="size-3.5" />
                  Primer ingreso
                </Button>
              </div>
            </div>
          </Card>
        )}

        {upcomingDue && (
          <Card className="border-warning/25 bg-warning/[0.04] p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-warning/10 text-warning">
                  <Clock className="size-4" />
                </span>
                <div>
                  <p className="text-sm font-medium">
                    {pending.length} {pending.length === 1 ? 'gasto pendiente' : 'gastos pendientes'} en el período
                  </p>
                  <p className="text-xs text-muted">
                    Total {formatCOP(summary.pendingExpenseCents)} · Próximo vencimiento:{' '}
                    {upcomingDue.name} el {formatDateShort(upcomingDue.date)}
                  </p>
                </div>
              </div>
              <Button variant="secondary" size="sm" asChild>
                <Link to="/gastos">Gestionar gastos fijos</Link>
              </Button>
            </div>
          </Card>
        )}

        <div className="grid gap-4 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader className="flex-row items-start justify-between gap-3">
              <div>
                <CardTitle>Ingresos vs. gastos</CardTitle>
                <CardDescription>Comparación mensual del año {period.year}</CardDescription>
              </div>
              <ChartCardBadge>{period.year}</ChartCardBadge>
            </CardHeader>
            <CardContent>
              <IncomeExpenseChart data={series} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-start justify-between gap-3">
              <div>
                <CardTitle>Distribución de gastos</CardTitle>
                <CardDescription>Gastos pagados por categoría</CardDescription>
              </div>
              <Badge variant="outline">{periodLabel(period, 'short')}</Badge>
            </CardHeader>
            <CardContent>
              <ExpenseCategoryChart data={expenseByCategory} />
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Evolución mensual</CardTitle>
              <CardDescription>Balance mensual (ingresos − gastos) en {period.year}</CardDescription>
            </CardHeader>
            <CardContent>
              <MonthlyEvolutionChart data={series} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Evolución del ahorro</CardTitle>
              <CardDescription>Aportes registrados por mes en {period.year}</CardDescription>
            </CardHeader>
            <CardContent>
              <SavingsEvolutionChart data={series} />
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-4 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader className="flex-row items-start justify-between gap-3">
              <div>
                <CardTitle>Movimientos recientes</CardTitle>
                <CardDescription>Últimos registros de {periodLabel(period).toLowerCase()}</CardDescription>
              </div>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/reportes">Ver reportes</Link>
              </Button>
            </CardHeader>
            <CardContent className="pt-0">
              {recent.length === 0 ? (
                <EmptyState
                  icon={Receipt}
                  title="Sin movimientos en este período"
                  description="Cambia de mes o registra un nuevo ingreso o gasto."
                  className="my-3"
                  action={
                    <Button size="sm" onClick={() => openQuickAdd('expense')}>
                      <Plus className="size-3.5" />
                      Registrar movimiento
                    </Button>
                  }
                />
              ) : (
                <div className="divide-y divide-border/70">
                  {recent.map((transaction) => (
                    <TransactionListItem
                      key={transaction.id}
                      transaction={transaction}
                      category={
                        transaction.categoryId
                          ? categoryMap.get(transaction.categoryId)
                          : undefined
                      }
                      accountLabel={accountMap.get(transaction.accountId)?.name}
                      transferAccountLabel={
                        transaction.transferAccountId
                          ? accountMap.get(transaction.transferAccountId)?.name
                          : undefined
                      }
                    />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Saldo por cuenta</CardTitle>
              <CardDescription>
                Patrimonio total:{' '}
                <span className={cn('font-semibold', totalNetWorth >= 0 ? 'text-primary' : 'text-expense')}>
                  {formatCOP(totalNetWorth)}
                </span>
              </CardDescription>
            </CardHeader>
            <CardContent>
              {activeAccounts.length === 0 ? (
                <EmptyState
                  icon={Landmark}
                  title="Sin cuentas activas"
                  description="Crea una cuenta para empezar a controlar tus saldos."
                  action={
                    <Button size="sm" variant="secondary" asChild>
                      <Link to="/cuentas">Crear cuenta</Link>
                    </Button>
                  }
                />
              ) : (
                <ul className="space-y-1">
                  {activeAccounts.slice(0, 5).map((account) => {
                    const balance = balances.get(account.id) ?? 0
                    return (
                      <li
                        key={account.id}
                        className="flex items-center justify-between gap-3 rounded-lg px-1 py-2"
                      >
                        <span className="flex min-w-0 items-center gap-2 text-sm">
                          <Wallet className="size-3.5 shrink-0 text-subtle" />
                          <span className="truncate text-muted">{account.name}</span>
                        </span>
                        <span
                          className={cn(
                            'tabular text-sm font-medium',
                            balance < 0 ? 'text-expense' : 'text-foreground',
                          )}
                        >
                          {formatCOP(balance)}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              )}
              <Button variant="secondary" size="sm" className="mt-4 w-full" asChild>
                <Link to="/cuentas">Gestionar cuentas</Link>
              </Button>
            </CardContent>
          </Card>
        </div>

        <p className="pb-2 text-center text-[11px] text-subtle">
          Los saldos se calculan con movimientos confirmados. Total en cuentas activas:{' '}
          {formatCOP(sumCents(activeAccounts.map((account) => balances.get(account.id) ?? 0)))}
        </p>
      </div>
    </>
  )
}
