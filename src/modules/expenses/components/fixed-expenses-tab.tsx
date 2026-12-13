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
import { useDeleteTransaction, useUpdateTransaction } from '@/hooks/use-transactions'
import { filterByPeriod } from '@/domain/financial'
import { dueDateLabel, formatDateShort } from '@/lib/dates'
import { FREQUENCY_LABELS } from '@/lib/labels'
import { formatCOP, sumCents } from '@/lib/money'
import { toErrorMessage } from '@/lib/utils'
import type { Account, Category, RecurringExpense, Transaction } from '@/types/domain'
import type { TransactionInput } from '@/services/transactions.service'
import { RecurringExpenseDialog } from './recurring-expense-dialog'
import { TransactionFormDialog } from '@/modules/transactions/components/transaction-form-dialog'

function toInput(transaction: Transaction): TransactionInput {
  return {
    type: 'expense',
    status: transaction.status,
    name: transaction.name,
    amountCents: transaction.amountCents,
    date: transaction.date,
    accountId: transaction.accountId,
    categoryId: transaction.categoryId ?? '',
    expenseKind: 'fixed',
    description: transaction.description,
  }
}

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
  const updateTransaction = useUpdateTransaction()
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

  const categoryMap = new Map(categories.map((category) => [category.id, category]))
  const accountMap = new Map(accounts.map((account) => [account.id, account]))

  const occurrences = filterByPeriod(transactions, period)
    .filter((transaction) => transaction.type === 'expense' && transaction.expenseKind === 'fixed')
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === 'pending' ? -1 : 1
      return a.date.localeCompare(b.date)
    })

  const pendingCents = sumCents(
    occurrences.filter((t) => t.status === 'pending').map((t) => t.amountCents),
  )
  const paidCents = sumCents(
    occurrences.filter((t) => t.status === 'settled').map((t) => t.amountCents),
  )
  const activeTemplates = recurringExpenses.filter((template) => template.isActive)

  const markStatus = (transaction: Transaction, status: 'pending' | 'settled') => {
    updateTransaction.mutate(
      { id: transaction.id, input: { ...toInput(transaction), status } },
      {
        onSuccess: () =>
          toast.success(status === 'settled' ? 'Gasto marcado como pagado.' : 'Gasto marcado como pendiente.'),
        onError: (error) => toast.error(toErrorMessage(error)),
      },
    )
  }

  const generate = () => {
    generateMutation.mutate(
      { year: period.year, month: period.month },
      {
        onSuccess: (count) =>
          toast.success(
            count > 0
              ? `Se generaron ${count} ${count === 1 ? 'obligación' : 'obligaciones'}. Las existentes no se duplicaron.`
              : 'No había obligaciones nuevas por generar.',
          ),
        onError: (error) => toast.error(toErrorMessage(error)),
      },
    )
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
              Gastos fijos generados para {String(period.month).padStart(2, '0')}/{period.year}
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={generate} disabled={generateMutation.isPending}>
              {generateMutation.isPending ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Repeat className="size-3.5" />
              )}
              Generar mes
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
                return (
                  <div key={transaction.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:gap-3">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <span
                        className={
                          transaction.status === 'settled'
                            ? 'grid size-9 shrink-0 place-items-center rounded-xl bg-income/10 text-income'
                            : 'grid size-9 shrink-0 place-items-center rounded-xl bg-warning/10 text-warning'
                        }
                      >
                        {transaction.status === 'settled' ? (
                          <CheckCircle2 className="size-4" />
                        ) : (
                          <CalendarClock className="size-4" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{transaction.name}</p>
                        <p className="flex flex-wrap items-center gap-x-2 text-xs text-subtle">
                          <span className="flex items-center gap-1">
                            <CategoryDot color={category?.color ?? '#64748b'} />
                            {category?.name ?? 'Sin categoría'}
                          </span>
                          <span>· {accountMap.get(transaction.accountId)?.name ?? '—'}</span>
                          <span>· {formatDateShort(transaction.date)}</span>
                          {transaction.status === 'pending' && (
                            <span className="text-warning">{dueDateLabel(transaction.date)}</span>
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-3 sm:justify-end">
                      <p className="tabular text-sm font-semibold">{formatCOP(transaction.amountCents)}</p>
                      <Badge variant={transaction.status === 'settled' ? 'income' : 'warning'}>
                        {transaction.status === 'settled' ? 'Pagado' : 'Pendiente'}
                      </Badge>
                      <div className="flex items-center gap-0.5">
                        {transaction.status === 'settled' ? (
                          <Button
                            variant="ghost"
                            size="iconSm"
                            title="Marcar como pendiente"
                            aria-label="Marcar como pendiente"
                            onClick={() => markStatus(transaction, 'pending')}
                          >
                            <RotateCcw className="size-4" />
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="iconSm"
                            title="Marcar como pagado"
                            aria-label="Marcar como pagado"
                            onClick={() => markStatus(transaction, 'settled')}
                          >
                            <CheckCircle2 className="size-4 text-income" />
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
