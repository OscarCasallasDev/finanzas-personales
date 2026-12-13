import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Banknote,
  CalendarClock,
  CreditCard,
  History,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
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
import { useToast } from '@/components/ui/toast'
import { useAccounts } from '@/hooks/use-accounts'
import {
  useDebtPayments,
  useDebts,
  useDeleteDebt,
  useDeleteDebtPayment,
} from '@/hooks/use-debts'
import { buildDebtProgress, summarizeDebts } from '@/domain/financial'
import { dueDateLabel, formatDateShort } from '@/lib/dates'
import { DEBT_PRIORITY_LABELS } from '@/lib/labels'
import { formatCOP, formatPercent } from '@/lib/money'
import { toErrorMessage } from '@/lib/utils'
import type { Debt, DebtPayment } from '@/types/domain'
import { DebtDialog } from '../components/debt-dialog'
import { DebtHistoryDialog } from '../components/debt-history-dialog'
import { DebtPaymentDialog } from '../components/debt-payment-dialog'

export function DebtsPage() {
  const toast = useToast()
  const debtsQuery = useDebts()
  const paymentsQuery = useDebtPayments()
  const accountsQuery = useAccounts()
  const deleteDebtMutation = useDeleteDebt()
  const deletePaymentMutation = useDeleteDebtPayment()

  const [debtDialogOpen, setDebtDialogOpen] = useState(false)
  const [editingDebt, setEditingDebt] = useState<Debt | null>(null)
  const [paymentDebt, setPaymentDebt] = useState<Debt | null>(null)
  const [historyDebt, setHistoryDebt] = useState<Debt | null>(null)
  const [deletingDebt, setDeletingDebt] = useState<Debt | null>(null)
  const [deletingPayment, setDeletingPayment] = useState<DebtPayment | null>(null)

  const debts = debtsQuery.data ?? []
  const payments = paymentsQuery.data ?? []
  const accounts = accountsQuery.data ?? []

  const progressRows = buildDebtProgress(debts, payments)
  const totals = summarizeDebts(progressRows)
  const activeRows = progressRows.filter((row) => !row.isPaid)
  const upcoming = activeRows
    .filter((row) => row.debt.dueDate)
    .sort((a, b) => (a.debt.dueDate ?? '').localeCompare(b.debt.dueDate ?? ''))
    .slice(0, 3)

  const loading =
    debtsQuery.isPending || paymentsQuery.isPending || accountsQuery.isPending
  const error = debtsQuery.error ?? paymentsQuery.error ?? accountsQuery.error

  const paymentProgress = paymentDebt
    ? (progressRows.find((row) => row.debt.id === paymentDebt.id) ?? null)
    : null

  const openCreate = () => {
    setEditingDebt(null)
    setDebtDialogOpen(true)
  }

  if (loading) {
    return (
      <>
        <PageHeader title="Deudas" description="Controla saldos pendientes, pagos y vencimientos." />
        <LoadingBlock />
      </>
    )
  }

  if (error) {
    return (
      <>
        <PageHeader title="Deudas" description="Controla saldos pendientes, pagos y vencimientos." />
        <ErrorState
          message={toErrorMessage(error)}
          onRetry={() => {
            void debtsQuery.refetch()
            void paymentsQuery.refetch()
            void accountsQuery.refetch()
          }}
        />
      </>
    )
  }

  return (
    <>
      <PageHeader
        title="Deudas personales"
        description="Préstamos con personas o acreedores, sin intereses inventados. La tarjeta de crédito se gestiona en su propio módulo."
        actions={
          <>
            <Button variant="secondary" asChild>
              <Link to="/tarjeta">
                <CreditCard className="size-4" />
                Tarjeta de crédito
              </Link>
            </Button>
            <Button onClick={openCreate}>
              <Plus className="size-4" />
              Nueva deuda
            </Button>
          </>
        }
      />

      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Card className="p-4">
            <p className="text-xs uppercase tracking-wide text-subtle">Valor inicial total</p>
            <p className="mt-1 tabular text-xl font-semibold">{formatCOP(totals.initialCents)}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs uppercase tracking-wide text-subtle">Total pagado</p>
            <p className="mt-1 tabular text-xl font-semibold text-income">{formatCOP(totals.paidCents)}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs uppercase tracking-wide text-subtle">Saldo pendiente</p>
            <p className="mt-1 tabular text-xl font-semibold text-expense">
              {formatCOP(totals.outstandingCents)}
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-xs uppercase tracking-wide text-subtle">Deudas activas</p>
            <p className="mt-1 text-xl font-semibold">{activeRows.length}</p>
          </Card>
        </div>

        {upcoming.length > 0 && (
          <Card className="border-warning/25 bg-warning/[0.04] p-4">
            <div className="flex flex-col gap-2">
              <p className="flex items-center gap-2 text-sm font-medium">
                <CalendarClock className="size-4 text-warning" />
                Próximos vencimientos
              </p>
              <div className="grid gap-2 sm:grid-cols-3">
                {upcoming.map((row) => (
                  <div key={row.debt.id} className="rounded-lg border border-border bg-card/60 px-3 py-2">
                    <p className="truncate text-xs font-medium">{row.debt.name}</p>
                    <p className="text-[11px] text-subtle">
                      {row.debt.dueDate ? dueDateLabel(row.debt.dueDate) : ''} ·{' '}
                      {formatCOP(row.outstandingCents)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </Card>
        )}

        {progressRows.length === 0 ? (
          <EmptyState
            icon={CreditCard}
            title="Aún no tienes deudas registradas"
            description="Registra créditos, tarjetas o préstamos personales para controlar su saldo y sus pagos."
            action={
              <Button onClick={openCreate}>
                <Plus className="size-4" />
                Registrar deuda
              </Button>
            }
          />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {progressRows.map((row) => {
              const debt = row.debt
              return (
                <Card key={debt.id} className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={
                          row.isPaid
                            ? 'grid size-10 shrink-0 place-items-center rounded-xl bg-income/10 text-income'
                            : 'grid size-10 shrink-0 place-items-center rounded-xl bg-expense/10 text-expense'
                        }
                      >
                        <CreditCard className="size-5" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{debt.name}</p>
                        <p className="truncate text-[11px] text-subtle">
                          {debt.creditor ? `${debt.creditor} · ` : ''}
                          Prioridad {DEBT_PRIORITY_LABELS[debt.priority].toLowerCase()}
                          {' · '}
                          {debt.dueDate
                            ? `${dueDateLabel(debt.dueDate)} (${formatDateShort(debt.dueDate)})`
                            : 'Sin fecha de vencimiento'}
                        </p>
                      </div>
                    </div>
                    <Badge variant={row.isPaid ? 'income' : 'expense'}>
                      {row.isPaid ? 'Pagada' : 'Activa'}
                    </Badge>
                  </div>

                  <div className="mt-4 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-subtle">Pagado</span>
                      <span className="tabular font-medium">
                        {formatPercent(row.progressPct, 1)}
                      </span>
                    </div>
                    <Progress
                      value={row.progressPct}
                      barClassName={row.isPaid ? 'bg-income' : 'bg-primary'}
                    />
                    <div className="flex items-center justify-between text-xs">
                      <span className="tabular font-medium text-income">
                        {formatCOP(row.paidCents)}
                      </span>
                      <span className="text-subtle">de {formatCOP(debt.initialAmountCents)}</span>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2 text-xs">
                    <div className="rounded-lg border border-border bg-surface/50 px-2 py-2">
                      <p className="text-subtle">Pendiente</p>
                      <p className="mt-0.5 tabular font-medium text-expense">
                        {formatCOP(row.outstandingCents)}
                      </p>
                    </div>
                    <div className="rounded-lg border border-border bg-surface/50 px-2 py-2">
                      <p className="text-subtle">Pagos</p>
                      <p className="mt-0.5 font-medium">
                        {row.paymentCount}
                        {debt.installmentCount ? ` / ${debt.installmentCount}` : ''}
                      </p>
                    </div>
                    <div className="rounded-lg border border-border bg-surface/50 px-2 py-2">
                      <p className="text-subtle">Cuota</p>
                      <p className="mt-0.5 tabular font-medium">
                        {debt.installmentAmountCents != null
                          ? formatCOP(debt.installmentAmountCents)
                          : '—'}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-3">
                    <Button
                      size="sm"
                      onClick={() => setPaymentDebt(debt)}
                      disabled={row.isPaid}
                      title={row.isPaid ? 'La deuda ya está pagada' : undefined}
                    >
                      <Banknote className="size-3.5" />
                      Registrar pago
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setHistoryDebt(debt)}
                    >
                      <History className="size-3.5" />
                      Pagos ({row.paymentCount})
                    </Button>
                    <div className="ml-auto flex items-center gap-0.5">
                      <Button
                        variant="ghost"
                        size="iconSm"
                        aria-label="Editar deuda"
                        title="Editar"
                        onClick={() => {
                          setEditingDebt(debt)
                          setDebtDialogOpen(true)
                        }}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="iconSm"
                        aria-label="Eliminar deuda"
                        title="Eliminar"
                        className="text-expense hover:bg-expense/10"
                        onClick={() => setDeletingDebt(debt)}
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

        <Card>
          <CardHeader>
            <CardTitle>Cómo se evita el doble conteo</CardTitle>
            <CardDescription>
              Un pago de deuda afecta dos vistas distintas, nunca dos veces la misma.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-xs leading-relaxed text-muted">
              <li className="flex gap-2">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
                En <span className="text-foreground">gastos y flujo de caja</span>: aparece una sola vez
                como gasto pagado en la categoría “Pago de deudas”.
              </li>
              <li className="flex gap-2">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
                En <span className="text-foreground">deudas</span>: el mismo pago reduce el saldo pendiente
                a partir de los pagos registrados.
              </li>
              <li className="flex gap-2">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
                No se suman ambos efectos en un mismo indicador. El saldo pendiente no es un gasto adicional.
              </li>
            </ul>
          </CardContent>
        </Card>
      </div>

      <DebtDialog open={debtDialogOpen} onOpenChange={setDebtDialogOpen} debt={editingDebt} />

      <DebtPaymentDialog
        open={paymentDebt !== null}
        onOpenChange={(open) => !open && setPaymentDebt(null)}
        debt={paymentDebt}
        progress={paymentProgress}
      />

      <DebtHistoryDialog
        open={historyDebt !== null}
        onOpenChange={(open) => !open && setHistoryDebt(null)}
        debt={historyDebt}
        payments={payments}
        accounts={accounts}
        onRequestDelete={setDeletingPayment}
      />

      <ConfirmDialog
        open={deletingDebt !== null}
        onOpenChange={(open) => !open && setDeletingDebt(null)}
        title="Eliminar deuda"
        description={`Se eliminará "${deletingDebt?.name ?? ''}", sus pagos y los gastos asociados. Los saldos de las cuentas se recalcularán. Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar deuda"
        isPending={deleteDebtMutation.isPending}
        onConfirm={() => {
          if (!deletingDebt) return
          deleteDebtMutation.mutate(deletingDebt.id, {
            onSuccess: () => {
              toast.success('Deuda eliminada.')
              setDeletingDebt(null)
              if (historyDebt?.id === deletingDebt.id) setHistoryDebt(null)
              if (paymentDebt?.id === deletingDebt.id) setPaymentDebt(null)
            },
            onError: (mutationError) => toast.error(toErrorMessage(mutationError)),
          })
        }}
      />

      <ConfirmDialog
        open={deletingPayment !== null}
        onOpenChange={(open) => !open && setDeletingPayment(null)}
        title="Eliminar pago"
        description="Se eliminará el pago y su gasto asociado. El saldo pendiente de la deuda se recalculará."
        confirmLabel="Eliminar pago"
        isPending={deletePaymentMutation.isPending}
        onConfirm={() => {
          if (!deletingPayment) return
          deletePaymentMutation.mutate(deletingPayment.id, {
            onSuccess: () => {
              toast.success('Pago eliminado.')
              setDeletingPayment(null)
            },
            onError: (mutationError) => toast.error(toErrorMessage(mutationError)),
          })
        }}
      />
    </>
  )
}
