import { useState } from 'react'
import {
  Banknote,
  History,
  Landmark,
  Pencil,
  PiggyBank,
  Plus,
  Target,
  Trash2,
} from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/shared/states'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
} from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { useToast } from '@/components/ui/toast'
import { useAccounts } from '@/hooks/use-accounts'
import {
  useDeleteSavingsContribution,
  useDeleteSavingsGoal,
  useSavingsContributions,
  useSavingsGoals,
} from '@/hooks/use-savings'
import { buildSavingsProgress, summarizeSavings } from '@/domain/financial'
import { formatDateShort } from '@/lib/dates'
import { GOAL_STATUS_LABELS } from '@/lib/labels'
import { formatCOP, formatPercent } from '@/lib/money'
import { toErrorMessage } from '@/lib/utils'
import type { SavingsContribution, SavingsGoal } from '@/types/domain'
import { ContributionDialog } from '../components/contribution-dialog'
import { GoalHistoryDialog } from '../components/goal-history-dialog'
import { SavingsGoalDialog } from '../components/savings-goal-dialog'

function statusVariant(status: SavingsGoal['status']): 'default' | 'income' | 'muted' {
  if (status === 'completed') return 'income'
  if (status === 'cancelled') return 'muted'
  return 'default'
}

export function SavingsPage() {
  const toast = useToast()
  const goalsQuery = useSavingsGoals()
  const contributionsQuery = useSavingsContributions()
  const accountsQuery = useAccounts()
  const deleteGoal = useDeleteSavingsGoal()
  const deleteContribution = useDeleteSavingsContribution()

  const [goalDialogOpen, setGoalDialogOpen] = useState(false)
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null)
  const [contributionGoal, setContributionGoal] = useState<SavingsGoal | null>(null)
  const [historyGoal, setHistoryGoal] = useState<SavingsGoal | null>(null)
  const [deletingGoal, setDeletingGoal] = useState<SavingsGoal | null>(null)
  const [deletingContribution, setDeletingContribution] =
    useState<SavingsContribution | null>(null)

  const goals = goalsQuery.data ?? []
  const contributions = contributionsQuery.data ?? []
  const accounts = accountsQuery.data ?? []
  const accountMap = new Map(accounts.map((account) => [account.id, account]))

  const progressRows = buildSavingsProgress(goals, contributions)
  const totals = summarizeSavings(progressRows)
  const activeGoals = progressRows.filter((row) => row.goal.status === 'active')
  const selectedContributionProgress = contributionGoal
    ? (progressRows.find((row) => row.goal.id === contributionGoal.id) ?? null)
    : null

  const loading =
    goalsQuery.isPending || contributionsQuery.isPending || accountsQuery.isPending
  const error = goalsQuery.error ?? contributionsQuery.error ?? accountsQuery.error

  const openCreate = () => {
    setEditingGoal(null)
    setGoalDialogOpen(true)
  }

  if (loading) {
    return (
      <>
        <PageHeader title="Ahorros y metas" description="Reserva y transfiere dinero hacia tus objetivos." />
        <LoadingBlock />
      </>
    )
  }

  if (error) {
    return (
      <>
        <PageHeader title="Ahorros y metas" description="Reserva y transfiere dinero hacia tus objetivos." />
        <ErrorState
          message={toErrorMessage(error)}
          onRetry={() => {
            void goalsQuery.refetch()
            void contributionsQuery.refetch()
            void accountsQuery.refetch()
          }}
        />
      </>
    )
  }

  return (
    <>
      <PageHeader
        title="Ahorros y metas"
        description="Distingue el dinero reservado del realmente transferido a una cuenta de ahorro. Un aporte nunca se cuenta como ingreso."
        actions={
          <Button onClick={openCreate}>
            <Plus className="size-4" />
            Nueva meta
          </Button>
        }
      />

      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Card className="p-4">
            <p className="text-xs uppercase tracking-wide text-subtle">Ahorro acumulado</p>
            <p className="mt-1 tabular text-xl font-semibold text-primary">
              {formatCOP(totals.contributedCents)}
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-xs uppercase tracking-wide text-subtle">Reservado</p>
            <p className="mt-1 tabular text-xl font-semibold">{formatCOP(totals.reservedCents)}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs uppercase tracking-wide text-subtle">Transferido</p>
            <p className="mt-1 tabular text-xl font-semibold text-info">
              {formatCOP(totals.transferredCents)}
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-xs uppercase tracking-wide text-subtle">Metas activas</p>
            <p className="mt-1 text-xl font-semibold">{activeGoals.length}</p>
          </Card>
        </div>

        {progressRows.length === 0 ? (
          <EmptyState
            icon={Target}
            title="Aún no tienes metas de ahorro"
            description="Crea una meta con valor objetivo y registra aportes. Puedes asociarla a una cuenta de ahorro para transferir el dinero de verdad."
            action={
              <Button onClick={openCreate}>
                <Plus className="size-4" />
                Crear primera meta
              </Button>
            }
          />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {progressRows.map((row) => {
              const goal = row.goal
              const savingsAccount = goal.accountId ? accountMap.get(goal.accountId) : undefined
              return (
                <Card key={goal.id} className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={
                          goal.status === 'active'
                            ? 'grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary'
                            : 'grid size-10 shrink-0 place-items-center rounded-xl bg-elevated text-muted'
                        }
                      >
                        <PiggyBank className="size-5" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{goal.name}</p>
                        <p className="text-[11px] text-subtle">
                          {goal.targetDate
                            ? `Objetivo: ${formatDateShort(goal.targetDate)}`
                            : 'Sin fecha objetivo'}
                          {' · '}
                          {row.contributionCount}{' '}
                          {row.contributionCount === 1 ? 'aporte' : 'aportes'}
                        </p>
                      </div>
                    </div>
                    <Badge variant={statusVariant(goal.status)}>{GOAL_STATUS_LABELS[goal.status]}</Badge>
                  </div>

                  <div className="mt-4 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-subtle">Avance</span>
                      <span className="tabular font-medium">{formatPercent(row.progressPct, 1)}</span>
                    </div>
                    <Progress
                      value={row.progressPct}
                      barClassName={row.progressPct >= 100 ? 'bg-income' : 'bg-primary'}
                    />
                    <div className="flex items-center justify-between text-xs">
                      <span className="tabular font-medium">{formatCOP(row.contributedCents)}</span>
                      <span className="text-subtle">de {formatCOP(goal.targetAmountCents)}</span>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2 text-xs">
                    <div className="rounded-lg border border-border bg-surface/50 px-2 py-2">
                      <p className="text-subtle">Reservado</p>
                      <p className="mt-0.5 tabular font-medium">{formatCOP(row.reservedCents)}</p>
                    </div>
                    <div className="rounded-lg border border-border bg-surface/50 px-2 py-2">
                      <p className="text-subtle">Transferido</p>
                      <p className="mt-0.5 tabular font-medium text-info">
                        {formatCOP(row.transferredCents)}
                      </p>
                    </div>
                    <div className="rounded-lg border border-border bg-surface/50 px-2 py-2">
                      <p className="text-subtle">Restante</p>
                      <p className="mt-0.5 tabular font-medium">{formatCOP(row.remainingCents)}</p>
                    </div>
                  </div>

                  {savingsAccount && (
                    <p className="mt-3 flex items-center gap-1.5 text-[11px] text-subtle">
                      <Landmark className="size-3.5" />
                      Cuenta de ahorro: <span className="text-muted">{savingsAccount.name}</span>
                    </p>
                  )}

                  <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-3">
                    <Button
                      size="sm"
                      onClick={() => setContributionGoal(goal)}
                      disabled={goal.status !== 'active'}
                      title={goal.status !== 'active' ? 'Solo se aporta a metas activas' : undefined}
                    >
                      <Plus className="size-3.5" />
                      Aportar
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setHistoryGoal(goal)}
                    >
                      <History className="size-3.5" />
                      Historial
                    </Button>
                    <div className="ml-auto flex items-center gap-0.5">
                      <Button
                        variant="ghost"
                        size="iconSm"
                        aria-label="Editar meta"
                        title="Editar"
                        onClick={() => {
                          setEditingGoal(goal)
                          setGoalDialogOpen(true)
                        }}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="iconSm"
                        aria-label="Eliminar meta"
                        title="Eliminar"
                        className="text-expense hover:bg-expense/10"
                        onClick={() => setDeletingGoal(goal)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </div>
                </Card>
              )
            })}
          </div>
        )}

        <Card className="p-4">
          <div className="flex items-start gap-3 text-xs leading-relaxed text-muted">
            <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-elevated text-subtle">
              <Banknote className="size-4" />
            </span>
            <p>
              <span className="font-medium text-foreground">Cómo se evita duplicar dinero:</span>{' '}
              el ahorro se cuenta una sola vez desde los aportes. Si un aporte se transfiere,
              solo cambia el saldo entre cuentas (transferencia interna), nunca aparece como
              ingreso ni como gasto. Los aportes reservados no modifican saldos.
            </p>
          </div>
        </Card>
      </div>

      <SavingsGoalDialog
        open={goalDialogOpen}
        onOpenChange={setGoalDialogOpen}
        goal={editingGoal}
      />

      <ContributionDialog
        open={contributionGoal !== null}
        onOpenChange={(open) => !open && setContributionGoal(null)}
        goal={contributionGoal}
        progress={selectedContributionProgress}
      />

      <GoalHistoryDialog
        open={historyGoal !== null}
        onOpenChange={(open) => !open && setHistoryGoal(null)}
        goal={historyGoal}
        contributions={contributions}
        accounts={accounts}
        onRequestDelete={setDeletingContribution}
      />

      <ConfirmDialog
        open={deletingGoal !== null}
        onOpenChange={(open) => !open && setDeletingGoal(null)}
        title="Eliminar meta de ahorro"
        description={`Se eliminará "${deletingGoal?.name ?? ''}", sus aportes y las transferencias asociadas. Los saldos se recalcularán. Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar meta"
        isPending={deleteGoal.isPending}
        onConfirm={() => {
          if (!deletingGoal) return
          deleteGoal.mutate(deletingGoal.id, {
            onSuccess: () => {
              toast.success('Meta eliminada.')
              setDeletingGoal(null)
              if (historyGoal?.id === deletingGoal.id) setHistoryGoal(null)
              if (contributionGoal?.id === deletingGoal.id) setContributionGoal(null)
            },
            onError: (mutationError) => toast.error(toErrorMessage(mutationError)),
          })
        }}
      />

      <ConfirmDialog
        open={deletingContribution !== null}
        onOpenChange={(open) => !open && setDeletingContribution(null)}
        title="Eliminar aporte"
        description={
          deletingContribution?.isTransfer
            ? 'Se eliminará el aporte y la transferencia entre cuentas asociada. Los saldos se recalcularán.'
            : 'Se eliminará el aporte reservado. Los saldos de cuentas no cambian.'
        }
        confirmLabel="Eliminar aporte"
        isPending={deleteContribution.isPending}
        onConfirm={() => {
          if (!deletingContribution) return
          deleteContribution.mutate(deletingContribution.id, {
            onSuccess: () => {
              toast.success('Aporte eliminado.')
              setDeletingContribution(null)
            },
            onError: (mutationError) => toast.error(toErrorMessage(mutationError)),
          })
        }}
      />
    </>
  )
}
