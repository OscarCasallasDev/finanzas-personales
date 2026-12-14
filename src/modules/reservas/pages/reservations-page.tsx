import { useState } from 'react'
import { CalendarClock, Plus, Target, Trash2, Pencil } from 'lucide-react'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { PageHeader } from '@/components/shared/page-header'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/shared/states'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { useToast } from '@/components/ui/toast'
import {
  useDeleteReserveTarget,
  usePhase3Ready,
  useReserveAllocations,
  useReserveTargets,
} from '@/hooks/use-reserves'
import { buildReserveProgress } from '@/domain/reserves'
import { payPeriodLabel } from '@/domain/pay-periods'
import { formatDateShort } from '@/lib/dates'
import { formatCOP, formatPercent, sumCents } from '@/lib/money'
import { toErrorMessage } from '@/lib/utils'
import type { ReserveTarget } from '@/types/domain'
import { ReserveAllocationDialog } from '../components/reserve-allocation-dialog'
import { ReserveTargetDialog } from '../components/reserve-target-dialog'

const KIND_LABELS = {
  card: 'Tarjeta',
  debt: 'Deuda',
  other: 'Otro pago',
} as const

export function ReservationsPage() {
  const toast = useToast()
  const ready = usePhase3Ready()
  const targetsQuery = useReserveTargets(ready)
  const allocationsQuery = useReserveAllocations(ready)
  const deleteMutation = useDeleteReserveTarget()

  const [targetDialogOpen, setTargetDialogOpen] = useState(false)
  const [editingTarget, setEditingTarget] = useState<ReserveTarget | null>(null)
  const [allocatingTarget, setAllocatingTarget] = useState<ReserveTarget | null>(null)
  const [deletingTarget, setDeletingTarget] = useState<ReserveTarget | null>(null)

  const targets = targetsQuery.data ?? []
  const allocations = allocationsQuery.data ?? []
  const activeTargets = targets.filter((target) => target.isActive)
  const progressRows = buildReserveProgress(activeTargets, allocations)
  const totals = {
    targetCents: sumCents(progressRows.map((row) => row.target.targetAmountCents)),
    reservedCents: sumCents(progressRows.map((row) => row.reservedCents)),
    remainingCents: sumCents(progressRows.map((row) => row.remainingCents)),
  }

  const loading = ready && (targetsQuery.isPending || allocationsQuery.isPending)
  const error = targetsQuery.error ?? allocationsQuery.error

  if (loading) {
    return (
      <>
        <PageHeader title="Reservas" description="Aparta dinero de tus quincenas para pagos futuros." />
        <LoadingBlock />
      </>
    )
  }

  if (error) {
    return (
      <>
        <PageHeader title="Reservas" description="Aparta dinero de tus quincenas para pagos futuros." />
        <ErrorState
          message={toErrorMessage(error)}
          onRetry={() => {
            void targetsQuery.refetch()
            void allocationsQuery.refetch()
          }}
        />
      </>
    )
  }

  return (
    <>
      <PageHeader
        title="Reservas"
        description="Aparta dinero de tus quincenas para un pago futuro. No mueve saldos ni crea gastos."
        actions={
          ready ? (
            <Button
              onClick={() => {
                setEditingTarget(null)
                setTargetDialogOpen(true)
              }}
            >
              <Plus className="size-4" />
              Nueva reserva
            </Button>
          ) : undefined
        }
      />

      {!ready ? (
        <EmptyState
          icon={Target}
          title="Reservas pendientes de activación"
          description="Aplica la migración de fase 3 en Supabase para activar las reservas entre quincenas."
        />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Card className="p-4">
              <p className="text-xs uppercase tracking-wide text-subtle">Total a reservar</p>
              <p className="mt-1 tabular text-xl font-semibold">{formatCOP(totals.targetCents)}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs uppercase tracking-wide text-subtle">Ya reservado</p>
              <p className="mt-1 tabular text-xl font-semibold text-primary">
                {formatCOP(totals.reservedCents)}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs uppercase tracking-wide text-subtle">Falta por reservar</p>
              <p className="mt-1 tabular text-xl font-semibold text-warning">
                {formatCOP(totals.remainingCents)}
              </p>
            </Card>
          </div>

          {progressRows.length === 0 ? (
            <EmptyState
              icon={Target}
              title="Sin reservas para pagos futuros"
              description="Por ejemplo, separa la cuota de tu tarjeta entre la quincena del 15 y la de fin de mes."
              action={
                <Button
                  onClick={() => {
                    setEditingTarget(null)
                    setTargetDialogOpen(true)
                  }}
                >
                  <Plus className="size-4" />
                  Nueva reserva
                </Button>
              }
            />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {progressRows.map((row) => (
                <Card key={row.target.id} className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                        <CalendarClock className="size-5" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{row.target.name}</p>
                        <p className="text-[11px] text-subtle">
                          {KIND_LABELS[row.target.kind]}
                          {row.target.dueDate
                            ? ` · ${formatDateShort(row.target.dueDate)}`
                            : ' · sin fecha límite'}
                        </p>
                      </div>
                    </div>
                    <Badge variant={row.remainingCents === 0 ? 'income' : 'outline'}>
                      {row.remainingCents === 0 ? 'Completa' : 'En curso'}
                    </Badge>
                  </div>

                  <div className="mt-4 space-y-1.5">
                    <div className="flex text-xs">
                      <span className="tabular font-medium">{formatCOP(row.reservedCents)}</span>
                      <span className="ml-auto text-subtle">
                        de {formatCOP(row.target.targetAmountCents)} ·{' '}
                        {formatPercent(row.progressPct, 1)}
                      </span>
                    </div>
                    <Progress
                      value={row.progressPct}
                      barClassName={row.remainingCents === 0 ? 'bg-income' : 'bg-primary'}
                    />
                    <p className="text-[11px] text-subtle">
                      Falta reservar {formatCOP(row.remainingCents)}
                    </p>
                  </div>

                  {row.allocations.length > 0 && (
                    <ul className="mt-3 space-y-1 rounded-xl border border-border bg-surface/50 p-2.5 text-[11px]">
                      {row.allocations.map((allocation) => (
                        <li key={allocation.id} className="flex items-center justify-between gap-2">
                          <span className="text-subtle">
                            {payPeriodLabel({
                              year: Number(allocation.periodMonth.slice(0, 4)),
                              month: Number(allocation.periodMonth.slice(5, 7)),
                              period: allocation.period,
                            })}
                          </span>
                          <span className="tabular font-medium">{formatCOP(allocation.amountCents)}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="mt-4 flex items-center gap-1.5 border-t border-border/60 pt-3">
                    <Button size="sm" onClick={() => setAllocatingTarget(row.target)}>
                      <Plus className="size-3.5" />
                      {row.remainingCents === 0 ? 'Editar quincenas' : 'Asignar quincena'}
                    </Button>
                    <div className="ml-auto flex items-center gap-0.5">
                      <Button
                        variant="ghost"
                        size="iconSm"
                        aria-label="Editar reserva"
                        onClick={() => {
                          setEditingTarget(row.target)
                          setTargetDialogOpen(true)
                        }}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="iconSm"
                        aria-label="Eliminar reserva"
                        className="text-expense hover:bg-expense/10"
                        onClick={() => setDeletingTarget(row.target)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      <ReserveTargetDialog
        open={targetDialogOpen}
        onOpenChange={setTargetDialogOpen}
        target={editingTarget}
      />

      <ReserveAllocationDialog
        open={allocatingTarget !== null}
        onOpenChange={(open) => !open && setAllocatingTarget(null)}
        target={allocatingTarget}
        allocations={allocations}
      />

      <ConfirmDialog
        open={deletingTarget !== null}
        onOpenChange={(open) => !open && setDeletingTarget(null)}
        title="Eliminar reserva"
        description={`Se eliminará "${deletingTarget?.name ?? ''}" y sus asignaciones por quincena. No se borran movimientos financieros.`}
        confirmLabel="Eliminar reserva"
        isPending={deleteMutation.isPending}
        onConfirm={() => {
          if (!deletingTarget) return
          deleteMutation.mutate(deletingTarget.id, {
            onSuccess: () => {
              toast.success('Reserva eliminada.')
              setDeletingTarget(null)
            },
            onError: (mutationError) => toast.error(toErrorMessage(mutationError)),
          })
        }}
      />
    </>
  )
}
