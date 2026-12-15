import { useMemo, useState } from 'react'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  FileJson,
  FileSpreadsheet,
  Filter,
  Percent,
  Scale,
  Wallet,
} from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { PeriodSelector } from '@/components/shared/period-selector'
import { CategoryDot } from '@/components/shared/entity-selects'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/shared/states'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useToast } from '@/components/ui/toast'
import { useAccounts } from '@/hooks/use-accounts'
import { useBudgets } from '@/hooks/use-budgets'
import { useCategories } from '@/hooks/use-categories'
import { usePeriod } from '@/hooks/use-period'
import { useSavingsContributions } from '@/hooks/use-savings'
import { useTransactions } from '@/hooks/use-transactions'
import {
  categoryBreakdown,
  filterByPeriod,
  filterByYear,
  filterTransactions,
  monthlySeries,
  summarizeTransactions,
} from '@/domain/financial'
import {
  buildExpenseGroupStats,
  expenseGroupForCategoryName,
} from '@/domain/insights'
import { MONTH_LABELS, currentPeriod, periodKey, periodLabel } from '@/lib/dates'
import { buildCsv, type CsvColumn } from '@/lib/csv'
import { formatCOP, formatPercent, numericFromCents, sumCents } from '@/lib/money'
import { cn, downloadFile, toErrorMessage } from '@/lib/utils'
import type { Transaction, TransactionType } from '@/types/domain'
import {
  ExpenseCategoryChart,
  IncomeExpenseChart,
  MonthlyEvolutionChart,
  SavingsEvolutionChart,
} from '@/modules/dashboard/components/dashboard-charts'

type Scope = 'month' | 'year'
type TypeFilter = 'all' | TransactionType

export function ReportsPage() {
  const { period } = usePeriod()
  const toast = useToast()
  const transactionsQuery = useTransactions()
  const categoriesQuery = useCategories()
  const accountsQuery = useAccounts()
  const contributionsQuery = useSavingsContributions()
  const budgetsQuery = useBudgets(period.year)

  const [scope, setScope] = useState<Scope>('month')
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all')
  const [categoryFilter, setCategoryFilter] = useState('all')

  const transactions = transactionsQuery.data ?? []
  const categories = categoriesQuery.data ?? []
  const accounts = accountsQuery.data ?? []
  const contributions = contributionsQuery.data ?? []
  const budgets = budgetsQuery.data ?? []

  const loading =
    transactionsQuery.isPending ||
    categoriesQuery.isPending ||
    accountsQuery.isPending ||
    contributionsQuery.isPending ||
    budgetsQuery.isPending
  const error =
    transactionsQuery.error ??
    categoriesQuery.error ??
    accountsQuery.error ??
    contributionsQuery.error ??
    budgetsQuery.error

  const accountMap = new Map(accounts.map((account) => [account.id, account]))
  const categoryMap = new Map(categories.map((category) => [category.id, category]))

  const categoryId = categoryFilter === 'all' ? undefined : categoryFilter
  const type = typeFilter === 'all' ? undefined : typeFilter

  const scoped = useMemo(
    () =>
      scope === 'month'
        ? filterByPeriod(transactions, period)
        : filterByYear(transactions, period.year),
    [transactions, scope, period],
  )

  const analysis = useMemo(
    () => filterTransactions(scoped, { type, categoryId }),
    [scoped, type, categoryId],
  )

  const yearAnalysis = useMemo(
    () =>
      filterTransactions(filterByYear(transactions, period.year), {
        type,
        categoryId,
      }),
    [transactions, period.year, type, categoryId],
  )

  const totals = summarizeTransactions(analysis)
  const yearTotals = summarizeTransactions(yearAnalysis)
  const scopedContributions = useMemo(
    () =>
      scope === 'month'
        ? filterByPeriod(contributions, period)
        : filterByYear(contributions, period.year),
    [contributions, scope, period],
  )
  const savingsCents =
    typeFilter === 'all'
      ? sumCents(scopedContributions.map((contribution) => contribution.amountCents))
      : 0

  const series = useMemo(
    () => monthlySeries(period.year, yearAnalysis, typeFilter === 'all' ? contributions : []),
    [period.year, yearAnalysis, contributions, typeFilter],
  )

  const categoryKind = typeFilter === 'income' ? 'income' : 'expense'
  const categoryData = useMemo(
    () => categoryBreakdown(yearAnalysis, categories, categoryKind),
    [yearAnalysis, categories, categoryKind],
  )

  const topCategories = categoryData.slice(0, 8)
  const currentMonth = currentPeriod()
  const groupStats = useMemo(
    () =>
      buildExpenseGroupStats({
        year: period.year,
        month: period.month,
        transactions,
        categories,
      }),
    [period.year, period.month, transactions, categories],
  )
  const personalBudgetCents = sumCents(
    budgets
      .filter(
        (budget) =>
          budget.month === period.month &&
          expenseGroupForCategoryName(
            categories.find((category) => category.id === budget.categoryId)?.name,
          ) === 'personal',
      )
      .map((budget) => budget.amountCents),
  )
  const personalGroup = groupStats.groups.find((group) => group.key === 'personal')
  const personalUsedPct =
    personalBudgetCents > 0
      ? Math.round(((personalGroup?.amountCents ?? 0) / personalBudgetCents) * 100)
      : 0
  const personalRemainingCents = Math.max(
    0,
    personalBudgetCents - (personalGroup?.amountCents ?? 0),
  )

  const filtersLabel = [
    scope === 'month' ? periodLabel(period) : `Año ${period.year}`,
    typeFilter === 'all'
      ? 'Todos los tipos'
      : typeFilter === 'income'
        ? 'Ingresos'
        : typeFilter === 'expense'
          ? 'Gastos'
          : 'Transferencias',
    categoryId ? (categoryMap.get(categoryId)?.name ?? 'Categoría') : 'Todas las categorías',
  ].join(' · ')

  const handleExportCsv = () => {
    const columns: CsvColumn<Transaction>[] = [
      { header: 'Fecha', value: (row) => row.date },
      { header: 'Tipo', value: (row) => row.type },
      { header: 'Estado', value: (row) => row.status },
      { header: 'Nombre', value: (row) => row.name },
      {
        header: 'Categoría',
        value: (row) => (row.categoryId ? (categoryMap.get(row.categoryId)?.name ?? '') : ''),
      },
      {
        header: 'Cuenta',
        value: (row) => accountMap.get(row.accountId)?.name ?? '',
      },
      {
        header: 'Cuenta destino',
        value: (row) =>
          row.transferAccountId ? (accountMap.get(row.transferAccountId)?.name ?? '') : '',
      },
      { header: 'Valor COP', value: (row) => numericFromCents(row.amountCents) },
      { header: 'Descripción', value: (row) => row.description ?? '' },
    ]
    const csv = buildCsv(analysis, columns)
    const filename =
      scope === 'month'
        ? `movimientos-${periodKey(period)}.csv`
        : `movimientos-${period.year}.csv`
    downloadFile(filename, csv, 'text/csv')
    toast.success(`CSV generado con ${analysis.length} movimientos.`)
  }

  const handleExportJson = () => {
    const payload = {
      app: 'finanzas-personales',
      generatedAt: new Date().toISOString(),
      filters: {
        scope,
        period,
        type: typeFilter,
        categoryId,
      },
      totals,
      savingsCents,
      yearTotals,
      categories: categoryData,
      monthlySeries: series,
      transactions: analysis.map((transaction) => ({
        id: transaction.id,
        date: transaction.date,
        type: transaction.type,
        status: transaction.status,
        name: transaction.name,
        category: transaction.categoryId
          ? (categoryMap.get(transaction.categoryId)?.name ?? null)
          : null,
        account: accountMap.get(transaction.accountId)?.name ?? null,
        transferAccount: transaction.transferAccountId
          ? (accountMap.get(transaction.transferAccountId)?.name ?? null)
          : null,
        amount: numericFromCents(transaction.amountCents),
        description: transaction.description,
      })),
    }
    const filename =
      scope === 'month'
        ? `reporte-${periodKey(period)}.json`
        : `reporte-${period.year}.json`
    downloadFile(filename, JSON.stringify(payload, null, 2), 'application/json')
    toast.success('Reporte JSON generado.')
  }

  if (loading) {
    return (
      <>
        <PageHeader title="Estadísticas" description="Analiza tus gastos, ingresos y ahorro." />
        <LoadingBlock />
      </>
    )
  }

  if (error) {
    return (
      <>
        <PageHeader title="Estadísticas" description="Analiza tus gastos, ingresos y ahorro." />
        <ErrorState
          message={toErrorMessage(error)}
          onRetry={() => {
            void transactionsQuery.refetch()
            void categoriesQuery.refetch()
            void accountsQuery.refetch()
            void contributionsQuery.refetch()
          }}
        />
      </>
    )
  }

  const categoryOptions = categories.filter(
    (category) =>
      category.isActive &&
      (typeFilter === 'all' || typeFilter === 'income' || typeFilter === 'expense'
        ? category.kind === typeFilter || typeFilter === 'all'
        : false),
  )

  return (
    <>
      <PageHeader
        title="Estadísticas"
        description="Analiza tus gastos, ingresos y ahorro."
        actions={
          <>
            <PeriodSelector />
            <Button variant="secondary" onClick={handleExportCsv}>
              <FileSpreadsheet className="size-4" />
              CSV
            </Button>
            <Button variant="secondary" onClick={handleExportJson}>
              <FileJson className="size-4" />
              JSON
            </Button>
          </>
        }
      />

      <div className="space-y-4">
        <Card className="p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-2">
              <span className="grid size-8 place-items-center rounded-lg bg-elevated text-subtle">
                <Filter className="size-4" />
              </span>
              <div className="flex rounded-xl border border-border bg-surface p-1">
                <button
                  type="button"
                  onClick={() => setScope('month')}
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                    scope === 'month'
                      ? 'bg-elevated text-foreground'
                      : 'text-muted hover:text-foreground',
                  )}
                >
                  Mes seleccionado
                </button>
                <button
                  type="button"
                  onClick={() => setScope('year')}
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                    scope === 'year'
                      ? 'bg-elevated text-foreground'
                      : 'text-muted hover:text-foreground',
                  )}
                >
                  Año {period.year}
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <Select
                value={typeFilter}
                onValueChange={(value) => {
                  setTypeFilter(value as TypeFilter)
                  setCategoryFilter('all')
                }}
              >
                <SelectTrigger className="sm:w-[190px]" aria-label="Tipo de movimiento">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos los movimientos</SelectItem>
                  <SelectItem value="income">Ingresos</SelectItem>
                  <SelectItem value="expense">Gastos</SelectItem>
                  <SelectItem value="transfer">Transferencias</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={categoryFilter}
                onValueChange={setCategoryFilter}
                disabled={typeFilter === 'transfer'}
              >
                <SelectTrigger className="sm:w-[210px]" aria-label="Categoría">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  <SelectItem value="all">Todas las categorías</SelectItem>
                  {categoryOptions.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      <span className="flex items-center gap-2">
                        <CategoryDot color={category.color} />
                        {category.name}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <p className="mt-3 text-[11px] text-subtle">{filtersLabel}</p>
        </Card>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Card className="p-4">
            <p className="flex items-center gap-1.5 text-xs uppercase tracking-wide text-subtle">
              <ArrowDownLeft className="size-3.5 text-income" />
              Ingresos
            </p>
            <p className="mt-1 tabular text-xl font-semibold text-income">
              {formatCOP(totals.incomeCents)}
            </p>
            <p className="text-[11px] text-subtle">
              {scope === 'month' ? 'Del mes' : 'Del año'}
            </p>
          </Card>
          <Card className="p-4">
            <p className="flex items-center gap-1.5 text-xs uppercase tracking-wide text-subtle">
              <ArrowUpRight className="size-3.5 text-expense" />
              Gastos
            </p>
            <p className="mt-1 tabular text-xl font-semibold text-expense">
              {formatCOP(totals.expenseCents)}
            </p>
            <p className="text-[11px] text-subtle">
              Pendientes: {formatCOP(totals.pendingExpenseCents)}
            </p>
          </Card>
          <Card className="p-4">
            <p className="flex items-center gap-1.5 text-xs uppercase tracking-wide text-subtle">
              <Scale className="size-3.5" />
              Balance
            </p>
            <p
              className={cn(
                'mt-1 tabular text-xl font-semibold',
                totals.balanceCents >= 0 ? 'text-primary' : 'text-expense',
              )}
            >
              {formatCOP(totals.balanceCents)}
            </p>
            <p className="text-[11px] text-subtle">Ingresos − gastos</p>
          </Card>
          <Card className="p-4">
            <p className="flex items-center gap-1.5 text-xs uppercase tracking-wide text-subtle">
              <Wallet className="size-3.5 text-primary" />
              Ahorro
            </p>
            <p className="mt-1 tabular text-xl font-semibold">{formatCOP(savingsCents)}</p>
            <p className="text-[11px] text-subtle">
              {typeFilter === 'all' ? 'Aportes del período' : 'No aplica al filtro de tipo'}
            </p>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>En qué se está utilizando el salario</CardTitle>
            <CardDescription>
              {periodLabel(period)} · porcentaje calculado sobre ingresos reales recibidos (
              {formatCOP(groupStats.incomeCents)})
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {personalBudgetCents > 0 && (
              <p
                className={cn(
                  'rounded-xl border px-3 py-2 text-xs',
                  personalUsedPct >= 100
                    ? 'border-expense/30 bg-expense/10 text-expense'
                    : personalUsedPct >= 80
                      ? 'border-warning/30 bg-warning/10 text-warning'
                      : 'border-border bg-surface/50 text-muted',
                )}
              >
                {personalUsedPct >= 80
                  ? `Ya utilizaste el ${personalUsedPct}% de tu presupuesto de gastos personales.`
                  : `Te quedan ${formatCOP(personalRemainingCents)} disponibles para gastos personales.`}
              </p>
            )}
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Grupo</TableHead>
                    <TableHead className="text-right">Gastado</TableHead>
                    <TableHead className="text-right">% ingresos</TableHead>
                    <TableHead className="text-right">Mes anterior</TableHead>
                    <TableHead className="text-right">Quincena 15</TableHead>
                    <TableHead className="text-right">Fin de mes</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {groupStats.groups.map((group) => (
                    <TableRow key={group.key}>
                      <TableCell className="font-medium">{group.label}</TableCell>
                      <TableCell className="tabular text-right">
                        {formatCOP(group.amountCents)}
                      </TableCell>
                      <TableCell className="tabular text-right">
                        {formatPercent(group.shareOfIncomePct)}
                      </TableCell>
                      <TableCell className="tabular text-right text-muted">
                        {formatCOP(group.previousMonthCents)}
                        {group.changePct !== null && group.previousMonthCents > 0 && (
                          <span
                            className={cn(
                              'ml-1 text-[10px]',
                              group.changePct > 0 ? 'text-expense' : 'text-income',
                            )}
                          >
                            {group.changePct > 0 ? '+' : ''}
                            {group.changePct.toFixed(0)}%
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="tabular text-right">
                        {formatCOP(group.midCents)}
                      </TableCell>
                      <TableCell className="tabular text-right">
                        {formatCOP(group.endCents)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        <div className="grid gap-4 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader>
              <CardTitle>Ingresos vs. gastos por mes</CardTitle>
              <CardDescription>
                Año {period.year} con los filtros seleccionados
              </CardDescription>
            </CardHeader>
            <CardContent>
              <IncomeExpenseChart data={series} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                {categoryKind === 'income' ? 'Ingresos por categoría' : 'Gastos por categoría'}
              </CardTitle>
              <CardDescription>Año {period.year}</CardDescription>
            </CardHeader>
            <CardContent>
              {typeFilter === 'transfer' ? (
                <p className="py-12 text-center text-sm text-subtle">
                  Las transferencias no tienen categoría.
                </p>
              ) : (
                <ExpenseCategoryChart data={categoryData} />
              )}
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Balance mensual</CardTitle>
              <CardDescription>Evolución del balance en {period.year}</CardDescription>
            </CardHeader>
            <CardContent>
              <MonthlyEvolutionChart data={series} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Evolución del ahorro</CardTitle>
              <CardDescription>Aportes por mes en {period.year}</CardDescription>
            </CardHeader>
            <CardContent>
              <SavingsEvolutionChart data={series} />
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-4 xl:grid-cols-5">
          <Card className="xl:col-span-2">
            <CardHeader>
              <CardTitle>Categorías con mayor {categoryKind === 'income' ? 'ingreso' : 'gasto'}</CardTitle>
              <CardDescription>Acumulado del año {period.year}</CardDescription>
            </CardHeader>
            <CardContent>
              {topCategories.length === 0 ? (
                <EmptyState
                  icon={Percent}
                  title="Sin datos para el filtro"
                  description="Cambia el tipo de movimiento, la categoría o el período."
                />
              ) : (
                <ul className="space-y-3">
                  {topCategories.map((category) => (
                    <li key={category.categoryId ?? category.name} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <span className="flex min-w-0 items-center gap-2">
                          <CategoryDot color={category.color} />
                          <span className="truncate">{category.name}</span>
                        </span>
                        <span className="tabular text-xs">{formatCOP(category.amountCents)}</span>
                      </div>
                      <Progress
                        value={category.sharePct}
                        barClassName={categoryKind === 'income' ? 'bg-income' : 'bg-expense'}
                      />
                      <p className="text-right text-[11px] text-subtle">
                        {formatPercent(category.sharePct, 1)} del total
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card className="xl:col-span-3">
            <CardHeader>
              <CardTitle>Comparación mensual</CardTitle>
              <CardDescription>
                Balance del año: {formatCOP(yearTotals.balanceCents)} · Ahorro del año:{' '}
                {formatCOP(
                  typeFilter === 'all'
                    ? sumCents(
                        filterByYear(contributions, period.year).map(
                          (contribution) => contribution.amountCents,
                        ),
                      )
                    : 0,
                )}
              </CardDescription>
            </CardHeader>
            <CardContent className="px-0 pb-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-5">Mes</TableHead>
                    <TableHead className="text-right">Ingresos</TableHead>
                    <TableHead className="text-right">Gastos</TableHead>
                    <TableHead className="text-right">Balance</TableHead>
                    <TableHead className="pr-5 text-right">Ahorro</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {series.map((point) => {
                    const isCurrent =
                      currentMonth.year === period.year && currentMonth.month === point.month
                    return (
                      <TableRow
                        key={point.month}
                        className={isCurrent ? 'bg-primary/[0.04]' : undefined}
                      >
                        <TableCell className="pl-5">
                          <span className="flex items-center gap-2">
                            {MONTH_LABELS[point.month - 1]}
                            {isCurrent && <Badge variant="outline">Actual</Badge>}
                          </span>
                        </TableCell>
                        <TableCell className="tabular text-right text-income">
                          {formatCOP(point.incomeCents)}
                        </TableCell>
                        <TableCell className="tabular text-right text-expense">
                          {formatCOP(point.expenseCents)}
                        </TableCell>
                        <TableCell
                          className={cn(
                            'tabular text-right',
                            point.balanceCents >= 0 ? 'text-foreground' : 'text-expense',
                          )}
                        >
                          {formatCOP(point.balanceCents)}
                        </TableCell>
                        <TableCell className="tabular pr-5 text-right text-muted">
                          {formatCOP(point.savingsCents)}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell className="pl-5">Total año</TableCell>
                    <TableCell className="tabular text-right">{formatCOP(yearTotals.incomeCents)}</TableCell>
                    <TableCell className="tabular text-right">{formatCOP(yearTotals.expenseCents)}</TableCell>
                    <TableCell className="tabular text-right">{formatCOP(yearTotals.balanceCents)}</TableCell>
                    <TableCell className="tabular pr-5 text-right">
                      {formatCOP(sumCents(series.map((point) => point.savingsCents)))}
                    </TableCell>
                  </TableRow>
                </TableFooter>
              </Table>
            </CardContent>
          </Card>
        </div>

        <Card className="p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-xs leading-relaxed text-muted">
              <p className="font-medium text-foreground">Exportación</p>
              <p>
                CSV con los movimientos filtrados ({analysis.length}) y JSON con el resumen,
                categorías y series. No se incluyen credenciales.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={handleExportCsv}>
                <Download className="size-3.5" />
                Exportar CSV
              </Button>
              <Button variant="secondary" size="sm" onClick={handleExportJson}>
                <FileJson className="size-3.5" />
                Exportar JSON
              </Button>
            </div>
          </div>
        </Card>
      </div>
    </>
  )
}
