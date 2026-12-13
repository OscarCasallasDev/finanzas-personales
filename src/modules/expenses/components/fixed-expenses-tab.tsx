import { useState } from 'react'
import {
  CalendarClock,
  CheckCircle2,
  Loader2,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { CategoryDot } from '@/components/shared/entity-selects'
import { EmptyState } from '@/components/shared/states'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { useToast } from '@/components/ui/toast'
import { usePeriod } from '@/hooks/use-period'
import {
  useDeleteRecurringExpense,
  useGenerateRecurringExpenses,
  useUpdateRecurringExpense,
} from '@/hooks/use-recurring'
import { useDeleteTransaction, useReopenObligation } from '@/hooks/use-transactions'
import {
  isSamePayPeriod,
  obligationState,
  OBLIGATION_STATE_LABELS,
  PAY_PERIOD_LABELS,
  payPeriodsForMonth,
  transactionPayPeriod,
} from '@/domain/pay-periods'
import { addMonthsToPeriod, dueDateLabel, formatDateShort } from '@/lib/dates'
import { FREQUENCY_LABELS } from '@/lib/labels'
import { formatCOP, sumCents } from '@/lib/money'
import { toErrorMessage } from '@/lib/utils'
import type { Account, Category, RecurringExpense, Transaction } from '@/types/domain'
import { ObligationPaymentDialog } from './obligation-payment-dialog'
import { RecurringExpenseDialog } from './recurring-expense-dialog'
import { TransactionFormDialog } from '@/modules/transactions/components/transaction-form-dialog'

export function FixedExpensesTab({
  transactions,
  accounts,
  categories,
  recurringExpenses,
}: {
  transactions: Transaction[]
  accounts: Account[]
  categories: Category[]
  recurringExpenses: RecurringExpense[]
}) {
  const { period } = usePeriod()
  const toast = useToast()
  const generateMutation = useGenerateRecurringExpenses()
  const reopenObligation = useReopenObligation()
  const deleteTransaction = useDeleteTransaction()
  const updateRecurring = useUpdateRecurringExpense()
  const deleteRecurring = useDeleteRecurringExpense()

  const [templateOpen, setTemplateOpen] = useState(false)
  const [editingTemplate, setEditingTemplate] = useState<RecurringExpense | null>(null)
  const [deletingTemplate, setDeletingTemplate] = useState<RecurringExpense | null>(null)
  const [occurrenceOpen, setOccurrenceOpen] = useState(false)
  const [editingOccurrence, setEditingOccurrence] = useState<Transaction | null>(null)
  const [deletingOccurrence, setDeletingOccurrence] = useState<Transaction | null>(null)
  const [singleOpen, setSingleOpen] = useState(false)
  const [paymentTransaction, setPaymentTransaction] = useState<Transaction | null>(null)

  const categoryMap = new Map(categories.map((category) => [category.id, category]))
  const accountMap = new Map(accounts.map((account) => [account.id, account]))

  const monthPeriods = payPeriodsForMonth(period.year, period.month)
  const occurrences = transactions
    .filter(
      (transaction) =>
        transaction.type === 'expense' &&
        transaction.expenseKind === 'fixed' &&
        monthPeriods.some((ref) => isSamePayPeriod(transactionPayPeriod(transaction), ref)),
    )
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === 'pending' ? -1 : 1
      return (a.dueDate ?? a.date).localeCompare(b.dueDate ?? b.date)
    })

  const pendingCents = sumCents(
    occurrences.filter((t) => t.status === 'pending').map((t) => t.amountCents),
  )
  const paidCents = sumCents(
    occurrences.filter((t) => t.status === 'settled').map((t) => t.amountCents),
  )
  const activeTemplates = recurringExpenses.filter((template) => template.isActive)

  const reopen = (transaction: Transaction) => {
    reopenObligation.mutate(transaction, {
      onSuccess: () => toast.success('Obligación devuelta a pendiente.'),
      onError: (error) => toast.error(toErrorMessage(error)),
    })
  }

  const generate = async () => {
    try {
      const next = addMonthsToPeriod({ year: period.year, month: period.month }, 1)
      let total = 0
      total += await generateMutation.mutateAsync({ year: period.year, month: period.month })
      total += await generateMutation.mutateAsync({ year: next.year, month: next.month })
      toast.success(
        total > 0
          ? `Se generaron ${total} obligaciones nuevas sin duplicados.`
          : 'No había obligaciones nuevas por generar.',
      )
    } catch (error) {
      toast.error(toErrorMessage(error))
    }
  }

  const openNewTemplate = () => {
    setEditingTemplate(null)
    setTemplateOpen(true)
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs uppercase tracking-wide text-subtle">Pendiente de pago</p>
          <p className="mt-1 tabular text-xl font-semibold text-warning">{formatCOP(pendingCents)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs uppercase tracking-wide text-subtle">Pagado</p>
          <p className="mt-1 tabular text-xl font-semibold text-income">{formatCOP(paidCents)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs uppercase tracking-wide text-subtle">Plantillas activas</p>
          <p className="mt-1 text-xl font-semibold">{activeTemplates.length}</p>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>Obligaciones del mes</CardTitle>
            <CardDescription>
              Dos quincenas de {String(period.month).padStart(2, '0')}/{period.year}; incluye
              vencimientos de los primeros 14 días del mes siguiente.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => void generate()} disabled={generateMutation.isPending}>
              {generateMutation.isPending ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Repeat className="size-3.5" />
              )}
              Generar obligaciones
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setSingleOpen(true)}>
              <Plus className="size-3.5" />
              Gasto fijo único
            </Button>
            <Button size="sm" onClick={openNewTemplate}>
              <CalendarClock className="size-3.5" />
              Nueva plantilla
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {occurrences.length === 0 ? (
            <EmptyState
              icon={CalendarClock}
              title="Sin obligaciones generadas"
              description="Crea una plantilla recurrente y genera las obligaciones del mes. También puedes registrar un gasto fijo único."
              action={
                <Button size="sm" onClick={openNewTemplate}>
                  <Plus className="size-3.5" />
                  Crear plantilla
                </Button>
              }
            />
          ) : (
            <div className="divide-y divide-border/70">
              {occurrences.map((transaction) => {
                const category = transaction.categoryId
                  ? categoryMap.get(transaction.categoryId)
                  : undefined
                const state = obligationState(transaction)
                const due = transaction.dueDate ?? transaction.date
                const paidDate = transaction.paidDate ?? (transaction.status === 'settled' ? transaction.date : null)
                const expected = transaction.expectedAmountCents ?? transaction.amountCents
                return (
                  <div key={transaction.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:gap-3">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <span
                        className={
                          state === 'paid'
                            ? 'grid size-9 shrink-0 place-items-center rounded-xl bg-income/10 text-income'
                            : state === 'overdue'
                              ? 'grid size-9 shrink-0 place-items-center rounded-xl bg-expense/10 text-expense'
                              : 'grid size-9 shrink-0 place-items-center rounded-xl bg-warning/10 text-warning'
                        }
                      >
                        {state === 'paid' ? (
                          <CheckCircle2 className="size-4" />
                        ) : (
                          <CalendarClock className="size-4" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-medium">{transaction.name}</p>
                          {transaction.payPeriod && (
                            <Badge variant="outline">
                              {PAY_PERIOD_LABELS[transaction.payPeriod]}
                            </Badge>
                          )}
                        </div>
                        <p className="flex flex-wrap items-center gap-x-2 text-xs text-subtle">
                          <span className="flex items-center gap-1">
                            <CategoryDot color={category?.color ?? '#64748b'} />
                            {category?.name ?? 'Sin categoría'}
                          </span>
                          <span>· {accountMap.get(transaction.accountId)?.name ?? '—'}</span>
                          <span>· Vence {formatDateShort(due)}</span>
                          {state === 'paid' && paidDate ? (
                            <span className="text-income">· Pagado {formatDateShort(paidDate)}</span>
                          ) : (
                            <span className={state === 'overdue' ? 'text-expense' : 'text-warning'}>
                              {dueDateLabel(due)}
                            </span>
                          )}
                        </p>
                        {state === 'paid' && expected !== transaction.amountCents && (
                          <p className="text-[11px] text-subtle">
                            Esperado {formatCOP(expected)} · pagado {formatCOP(transaction.amountCents)}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-3 sm:justify-end">
                      <p className="tabular text-sm font-semibold">{formatCOP(transaction.amountCents)}</p>
                      <Badge
                        variant={
                          state === 'paid'
                            ? 'income'
                            : state === 'overdue'
                              ? 'expense'
                              : state === 'due_soon'
                                ? 'warning'
                                : 'outline'
                        }
                      >
                        {OBLIGATION_STATE_LABELS[state]}
                      </Badge>
                      <div className="flex items-center gap-0.5">
                        {state === 'paid' ? (
                          <Button
                            variant="ghost"
                            size="iconSm"
                            title="Devolver a pendiente"
                            aria-label="Devolver a pendiente"
                            onClick={() => reopen(transaction)}
                          >
                            <RotateCcw className="size-4" />
                          </Button>
                        ) : (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setPaymentTransaction(transaction)}
                          >
                            <CheckCircle2 className="size-3.5 text-income" />
                            Pagar
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="iconSm"
                          aria-label="Editar obligación"
                          title="Editar"
                          onClick={() => {
                            setEditingOccurrence(transaction)
                            setOccurrenceOpen(true)
                          }}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="iconSm"
                          aria-label="Eliminar obligación"
                          title="Eliminar"
                          className="text-expense hover:bg-expense/10"
                          onClick={() => setDeletingOccurrence(transaction)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>Plantillas recurrentes</CardTitle>
            <CardDescription>
              Semanal, quincenal, mensual o anual. La generación es idempotente.
            </CardDescription>
          </div>
          <Button size="sm" variant="secondary" onClick={openNewTemplate}>
            <Plus className="size-3.5" />
            Nueva plantilla
          </Button>
        </CardHeader>
        <CardContent>
          {recurringExpenses.length === 0 ? (
            <EmptyState
              icon={Repeat}
              title="Sin gastos fijos recurrentes"
              description="Registra arriendo, servicios, suscripciones y otras obligaciones periódicas."
              action={
                <Button size="sm" onClick={openNewTemplate}>
                  <Plus className="size-3.5" />
                  Crear plantilla
                </Button>
              }
            />
          ) : (
            <div className="divide-y divide-border/70">
              {recurringExpenses.map((template) => {
                const category = categoryMap.get(template.categoryId)
                return (
                  <div key={template.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-medium">{template.name}</p>
                        <Badge variant={template.isActive ? 'default' : 'muted'}>
                          {template.isActive ? 'Activa' : 'Pausada'}
                        </Badge>
                        <Badge variant="outline">{PAY_PERIOD_LABELS[template.payPeriod]}</Badge>
                      </div>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-subtle">
                        <span className="flex items-center gap-1">
                          <CategoryDot color={category?.color ?? '#64748b'} />
                          {category?.name ?? 'Sin categoría'}
                        </span>
                        <span>· {FREQUENCY_LABELS[template.frequency]}</span>
                        <span>· Día {template.dueDay}</span>
                        <span>· {accountMap.get(template.accountId)?.name ?? '—'}</span>
                        <span>· {formatCOP(template.expectedAmountCents)}</span>
                      </p>
                    </div>
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="iconSm"
                        aria-label={template.isActive ? 'Pausar plantilla' : 'Activar plantilla'}
                        title={template.isActive ? 'Pausar' : 'Activar'}
                        disabled={updateRecurring.isPending}
                        onClick={() =>
                          updateRecurring.mutate(
                            { id: template.id, input: { isActive: !template.isActive } },
                            {
                              onSuccess: () =>
                                toast.success(
                                  template.isActive ? 'Plantilla pausada.' : 'Plantilla activada.',
                                ),
                              onError: (error) => toast.error(toErrorMessage(error)),
                            },
                          )
                        }
                      >
                        {template.isActive ? <Pause className="size-4" /> : <Play className="size-4" />}
                      </Button>
                      <Button
                        variant="ghost"
                        size="iconSm"
                        aria-label="Editar plantilla"
                        title="Editar"
                        onClick={() => {
                          setEditingTemplate(template)
                          setTemplateOpen(true)
                        }}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="iconSm"
                        aria-label="Eliminar plantilla"
                        title="Eliminar"
                        className="text-expense hover:bg-expense/10"
                        onClick={() => setDeletingTemplate(template)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <RecurringExpenseDialog
        open={templateOpen}
        onOpenChange={setTemplateOpen}
        template={editingTemplate}
      />

      <TransactionFormDialog
        open={occurrenceOpen}
        onOpenChange={setOccurrenceOpen}
        type="expense"
        transaction={editingOccurrence}
        defaultExpenseKind="fixed"
      />

      <TransactionFormDialog
        open={singleOpen}
        onOpenChange={setSingleOpen}
        type="expense"
        defaultExpenseKind="fixed"
      />

      <ObligationPaymentDialog
        open={paymentTransaction !== null}
        onOpenChange={(open) => !open && setPaymentTransaction(null)}
        transaction={paymentTransaction}
      />

      <ConfirmDialog
        open={deletingOccurrence !== null}
        onOpenChange={(open) => !open && setDeletingOccurrence(null)}
        title="Eliminar obligación"
        description={`Se eliminará "${deletingOccurrence?.name ?? ''}". Si vuelves a generar el mes, la plantilla podría crearla de nuevo.`}
        confirmLabel="Eliminar"
        isPending={deleteTransaction.isPending}
        onConfirm={() => {
          if (!deletingOccurrence) return
          deleteTransaction.mutate(deletingOccurrence.id, {
            onSuccess: () => {
              toast.success('Obligación eliminada.')
              setDeletingOccurrence(null)
            },
            onError: (error) => toast.error(toErrorMessage(error)),
          })
        }}
      />

      <ConfirmDialog
        open={deletingTemplate !== null}
        onOpenChange={(open) => !open && setDeletingTemplate(null)}
        title="Eliminar plantilla"
        description={`Se eliminará "${deletingTemplate?.name ?? ''}". Las obligaciones ya generadas se conservan como gastos fijos.`}
        confirmLabel="Eliminar plantilla"
        isPending={deleteRecurring.isPending}
        onConfirm={() => {
          if (!deletingTemplate) return
          deleteRecurring.mutate(deletingTemplate.id, {
            onSuccess: () => {
              toast.success('Plantilla eliminada.')
              setDeletingTemplate(null)
            },
            onError: (error) => toast.error(toErrorMessage(error)),
          })
        }}
      />
    </div>
  )
}
