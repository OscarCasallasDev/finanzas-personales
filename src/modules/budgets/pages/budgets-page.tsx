import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ChartPie,
  Pencil,
  Plus,
  Target,
  Trash2,
  Wallet,
} from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { PeriodSelector } from '@/components/shared/period-selector'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useToast } from '@/components/ui/toast'
import { useBudgetSettings, useBudgets, useDeleteBudget } from '@/hooks/use-budgets'
import { useCategories } from '@/hooks/use-categories'
import { usePeriod } from '@/hooks/use-period'
import { useSavingsContributions } from '@/hooks/use-savings'
import { useTransactions } from '@/hooks/use-transactions'
import {
  bucketSpending,
  buildBudgetProgress,
  buildReferenceDistribution,
  summarizeBudgets,
  summarizePeriod,
} from '@/domain/financial'
import { periodLabel } from '@/lib/dates'
import { formatCOP, formatPercent } from '@/lib/money'
import { cn, toErrorMessage } from '@/lib/utils'
import type { AlertLevel, BudgetProgress } from '@/types/domain'
import { BudgetDialog } from '../components/budget-dialog'
import { DistributionSettingsDialog } from '../components/distribution-settings-dialog'

function barClass(level: AlertLevel): string {
  if (level === 'exceeded' || level === 'reached') return 'bg-expense'
  if (level === 'warning') return 'bg-warning'
  return 'bg-primary'
}

function levelLabel(level: AlertLevel): string {
  if (level === 'exceeded') return 'Excedido'
  if (level === 'reached') return 'Límite alcanzado'
  if (level === 'warning') return 'Cerca del límite'
  return 'En curso'
}

function levelBadge(level: AlertLevel): 'default' | 'warning' | 'expense' {
  if (level === 'warning') return 'warning'
  if (level === 'ok') return 'default'
  return 'expense'
}

export function BudgetsPage() {
  const { period } = usePeriod()
  const toast = useToast()
  const budgetsQuery = useBudgets(period.year)
  const transactionsQuery = useTransactions()
  const categoriesQuery = useCategories()
  const contributionsQuery = useSavingsContributions()
  const settingsQuery = useBudgetSettings()
  const deleteMutation = useDeleteBudget()

  const [budgetOpen, setBudgetOpen] = useState(false)
  const [editingBudget, setEditingBudget] = useState<BudgetProgress | null>(null)
  const [deletingBudget, setDeletingBudget] = useState<BudgetProgress | null>(null)
  const [distributionOpen, setDistributionOpen] = useState(false)

  const budgets = budgetsQuery.data ?? []
  const transactions = transactionsQuery.data ?? []
  const categories = categoriesQuery.data ?? []
  const contributions = contributionsQuery.data ?? []
  const settings = settingsQuery.data ?? { needsPct: 50, wantsPct: 30, savingsPct: 20 }

  const progress = buildBudgetProgress(budgets, transactions, categories, period)
  const totals = summarizeBudgets(progress)
  const summary = summarizePeriod(transactions, contributions, period)
  const spending = bucketSpending(transactions, categories, period)
  const reference = buildReferenceDistribution(
    summary.incomeCents,
    settings,
    spending,
    summary.savingsCents,
  )

  const warnBudgets = progress.filter(
    (budget) => budget.level === 'warning' || budget.level === 'exceeded' || budget.level === 'reached',
  )

  const loading =
    budgetsQuery.isPending ||
    transactionsQuery.isPending ||
    categoriesQuery.isPending ||
    contributionsQuery.isPending
  const error =
    budgetsQuery.error ?? transactionsQuery.error ?? categoriesQuery.error ?? contributionsQuery.error

  const openCreate = () => {
    setEditingBudget(null)
    setBudgetOpen(true)
  }

  if (loading) {
    return (
      <>
        <PageHeader title="Presupuestos" description="Define límites mensuales por categoría." />
        <LoadingBlock />
      </>
    )
  }

  if (error) {
    return (
      <>
        <PageHeader title="Presupuestos" description="Define límites mensuales por categoría." />
        <ErrorState
          message={toErrorMessage(error)}
          onRetry={() => {
            void budgetsQuery.refetch()
            void transactionsQuery.refetch()
            void categoriesQuery.refetch()
            void contributionsQuery.refetch()
          }}
        />
      </>
    )
  }

  return (
    <>
      <PageHeader
        title="Presupuestos"
        description="Compara lo presupuestado con lo realmente gastado. Las alertas se activan al 80%, 100% y cuando se supera el límite."
        actions={
          <>
            <PeriodSelector />
            <Button variant="secondary" onClick={() => setDistributionOpen(true)}>
              <Target className="size-4" />
              Ajustar 50/30/20
            </Button>
            <Button onClick={openCreate}>
              <Plus className="size-4" />
              Nuevo presupuesto
            </Button>
          </>
        }
      />

      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Card className="p-4">
            <p className="text-xs uppercase tracking-wide text-subtle">Presupuestado</p>
            <p className="mt-1 tabular text-xl font-semibold">{formatCOP(totals.budgetCents)}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs uppercase tracking-wide text-subtle">Gastado</p>
            <p className="mt-1 tabular text-xl font-semibold text-expense">{formatCOP(totals.spentCents)}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs uppercase tracking-wide text-subtle">Restante</p>
            <p
              className={cn(
                'mt-1 tabular text-xl font-semibold',
                totals.remainingCents < 0 ? 'text-expense' : 'text-income',
              )}
            >
              {formatCOP(totals.remainingCents)}
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-xs uppercase tracking-wide text-subtle">Utilizado</p>
            <p className="mt-1 text-xl font-semibold">{formatPercent(totals.usedPct)}</p>
            <Progress
              value={totals.usedPct}
              className="mt-2"
              barClassName={barClass(totals.level)}
            />
          </Card>
        </div>

        {warnBudgets.length > 0 && (
          <Card className="border-warning/30 bg-warning/[0.04] p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-warning/10 text-warning">
                  <AlertTriangle className="size-4" />
                </span>
                <div>
                  <p className="text-sm font-medium">
                    {warnBudgets.length}{' '}
                    {warnBudgets.length === 1 ? 'categoría requiere atención' : 'categorías requieren atención'}
                  </p>
                  <p className="text-xs text-muted">
                    {warnBudgets
                      .map((budget) => `${budget.categoryName} (${formatPercent(budget.usedPct)})`)
                      .join(' · ')}
                  </p>
                </div>
              </div>
              <Button variant="secondary" size="sm" asChild>
                <Link to="/gastos">Revisar gastos</Link>
              </Button>
            </div>
          </Card>
        )}

        <Card>
          <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle>Presupuestos de {periodLabel(period).toLowerCase()}</CardTitle>
              <CardDescription>
                El gastado corresponde a gastos pagados de cada categoría en el mes.
              </CardDescription>
            </div>
            <Button size="sm" variant="secondary" onClick={openCreate}>
              <Plus className="size-3.5" />
              Agregar
            </Button>
          </CardHeader>
          <CardContent>
            {progress.length === 0 ? (
              <EmptyState
                icon={ChartPie}
                title="Sin presupuestos para este mes"
                description="Define un límite por categoría para controlar tus gastos y recibir alertas."
                action={
                  <Button size="sm" onClick={openCreate}>
                    <Plus className="size-3.5" />
                    Crear presupuesto
                  </Button>
                }
              />
            ) : (
              <>
                <div className="hidden md:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Categoría</TableHead>
                        <TableHead className="text-right">Presupuesto</TableHead>
                        <TableHead className="text-right">Gastado</TableHead>
                        <TableHead className="text-right">Restante</TableHead>
                        <TableHead className="w-[220px]">Uso</TableHead>
                        <TableHead className="w-[90px] text-right">Acciones</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {progress.map((budget) => (
                        <TableRow key={budget.budgetId}>
                          <TableCell>
                            <span className="flex items-center gap-2 font-medium">
                              <CategoryDot color={budget.color} />
                              {budget.categoryName}
                            </span>
                          </TableCell>
                          <TableCell className="tabular text-right">
                            {formatCOP(budget.budgetCents)}
                          </TableCell>
                          <TableCell className="tabular text-right text-expense">
                            {formatCOP(budget.spentCents)}
                          </TableCell>
                          <TableCell
                            className={cn(
                              'tabular text-right',
                              budget.remainingCents < 0 ? 'text-expense' : 'text-income',
                            )}
                          >
                            {formatCOP(budget.remainingCents)}
                          </TableCell>
                          <TableCell>
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs tabular text-muted">
                                  {formatPercent(budget.usedPct)}
                                </span>
                                <Badge variant={levelBadge(budget.level)}>
                                  {levelLabel(budget.level)}
                                </Badge>
                              </div>
                              <Progress value={budget.usedPct} barClassName={barClass(budget.level)} />
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center justify-end gap-0.5">
                              <Button
                                variant="ghost"
                                size="iconSm"
                                aria-label="Editar presupuesto"
                                title="Editar"
                                onClick={() => {
                                  setEditingBudget(budget)
                                  setBudgetOpen(true)
                                }}
                              >
                                <Pencil className="size-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="iconSm"
                                aria-label="Eliminar presupuesto"
                                title="Eliminar"
                                className="text-expense hover:bg-expense/10"
                                onClick={() => setDeletingBudget(budget)}
                              >
                                <Trash2 className="size-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                <div className="space-y-2 md:hidden">
                  {progress.map((budget) => (
                    <div key={budget.budgetId} className="rounded-xl border border-border bg-surface/40 p-3">
                      <div className="flex items-start justify-between gap-2">
                        <span className="flex items-center gap-2 text-sm font-medium">
                          <CategoryDot color={budget.color} />
                          {budget.categoryName}
                        </span>
                        <Badge variant={levelBadge(budget.level)}>{levelLabel(budget.level)}</Badge>
                      </div>
                      <div className="mt-2 grid grid-cols-3 gap-2 text-xs">
                        <div>
                          <p className="text-subtle">Presupuesto</p>
                          <p className="tabular font-medium">{formatCOP(budget.budgetCents)}</p>
                        </div>
                        <div>
                          <p className="text-subtle">Gastado</p>
                          <p className="tabular font-medium text-expense">{formatCOP(budget.spentCents)}</p>
                        </div>
                        <div>
                          <p className="text-subtle">Restante</p>
                          <p className={cn('tabular font-medium', budget.remainingCents < 0 ? 'text-expense' : 'text-income')}>
                            {formatCOP(budget.remainingCents)}
                          </p>
                        </div>
                      </div>
                      <Progress
                        value={budget.usedPct}
                        className="mt-3"
                        barClassName={barClass(budget.level)}
                      />
                      <div className="mt-2 flex items-center justify-between">
                        <span className="text-xs text-subtle">{formatPercent(budget.usedPct)} utilizado</span>
                        <div className="flex items-center gap-0.5">
                          <Button
                            variant="ghost"
                            size="iconSm"
                            aria-label="Editar presupuesto"
                            onClick={() => {
                              setEditingBudget(budget)
                              setBudgetOpen(true)
                            }}
                          >
                            <Pencil className="size-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="iconSm"
                            aria-label="Eliminar presupuesto"
                            className="text-expense hover:bg-expense/10"
                            onClick={() => setDeletingBudget(budget)}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle>Distribución de referencia</CardTitle>
              <CardDescription>
                Base: ingresos recibidos del mes ({formatCOP(summary.incomeCents)}). Puedes
                cambiar los porcentajes; no bloquean tus gastos.
              </CardDescription>
            </div>
            <Button size="sm" variant="secondary" onClick={() => setDistributionOpen(true)}>
              <Wallet className="size-3.5" />
              Editar porcentajes
            </Button>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 md:grid-cols-3">
              {reference.map((row) => (
                <div key={row.key} className="rounded-xl border border-border bg-surface/40 p-3">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="font-medium">
                      {row.label}{' '}
                      <span className="text-xs text-subtle">{formatPercent(row.targetPct)}</span>
                    </span>
                    <span className="tabular text-xs text-muted">
                      {formatCOP(row.actualCents)}
                    </span>
                  </div>
                  <Progress
                    value={row.usedPct}
                    className="mt-2"
                    barClassName={
                      row.key === 'savings'
                        ? 'bg-primary'
                        : barClass(row.level)
                    }
                  />
                  <p className="mt-1.5 text-[11px] text-subtle">
                    Meta {formatCOP(row.targetCents)} ·{' '}
                    {row.key === 'savings'
                      ? row.actualCents >= row.targetCents && row.targetCents > 0
                        ? 'objetivo alcanzado'
                        : 'aún por completar'
                      : `${formatPercent(row.usedPct)} de la referencia`}
                  </p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-subtle">
              Necesidades y deseos se calculan con la clasificación de cada categoría de gasto.
              El ahorro corresponde a los aportes registrados en metas durante el mes.
            </p>
          </CardContent>
        </Card>
      </div>

      <BudgetDialog open={budgetOpen} onOpenChange={setBudgetOpen} budget={editingBudget} />
      <DistributionSettingsDialog open={distributionOpen} onOpenChange={setDistributionOpen} />

      <ConfirmDialog
        open={deletingBudget !== null}
        onOpenChange={(open) => !open && setDeletingBudget(null)}
        title="Eliminar presupuesto"
        description={`Se eliminará el presupuesto de "${deletingBudget?.categoryName ?? ''}" para ${periodLabel(period).toLowerCase()}. Los gastos registrados no se modifican.`}
        confirmLabel="Eliminar presupuesto"
        isPending={deleteMutation.isPending}
        onConfirm={() => {
          if (!deletingBudget) return
          deleteMutation.mutate(deletingBudget.budgetId, {
            onSuccess: () => {
              toast.success('Presupuesto eliminado.')
              setDeletingBudget(null)
            },
            onError: (mutationError) => toast.error(toErrorMessage(mutationError)),
          })
        }}
      />
    </>
  )
}
