import { useEffect, useRef } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm } from 'react-hook-form'
import { Loader2 } from 'lucide-react'
import { AccountSelect, CategorySelect } from '@/components/shared/entity-selects'
import { CurrencyField, DateField, FormField } from '@/components/shared/form-fields'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input, Textarea } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/components/ui/toast'
import { useAccounts } from '@/hooks/use-accounts'
import { useCategories } from '@/hooks/use-categories'
import { useCreateRecurringExpense, useRecurringPriceHistory, useUpdateRecurringExpense } from '@/hooks/use-recurring'
import { todayISO, formatDateShort } from '@/lib/dates'
import { FREQUENCY_LABELS } from '@/lib/labels'
import { formatCentsForInput, formatCOP, parseAmountInput } from '@/lib/money'
import { toErrorMessage } from '@/lib/utils'
import type { Account, Category, RecurringExpense } from '@/types/domain'
import type { RecurringExpenseInput } from '@/services/recurring.service'
import {
  recurringExpenseSchema,
  type RecurringExpenseFormValues,
} from '../schemas'

function buildDefaults(
  categories: readonly Category[],
  accounts: readonly Account[],
  template?: RecurringExpense | null,
): RecurringExpenseFormValues {
  return {
    name: template?.name ?? '',
    expectedAmount: template ? formatCentsForInput(template.expectedAmountCents) : '',
    categoryId:
      template?.categoryId ??
      categories.find((category) => category.kind === 'expense' && category.isActive)?.id ??
      '',
    accountId: template?.accountId ?? accounts.find((account) => account.isActive)?.id ?? '',
    frequency: template?.frequency ?? 'monthly',
    dueDay: String(template?.dueDay ?? 1),
    payPeriod: template?.payPeriod ?? 'mid',
    startDate: template?.startDate ?? todayISO(),
    endDate: template?.endDate ?? '',
    description: template?.description ?? '',
  }
}

export function RecurringExpenseDialog({
  open,
  onOpenChange,
  template,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  template?: RecurringExpense | null
}) {
  const toast = useToast()
  const { data: categories = [] } = useCategories()
  const { data: accounts = [] } = useAccounts()
  const { data: priceHistory = [] } = useRecurringPriceHistory()
  const createMutation = useCreateRecurringExpense()
  const updateMutation = useUpdateRecurringExpense()
  const isPending = createMutation.isPending || updateMutation.isPending

  const form = useForm<RecurringExpenseFormValues>({
    resolver: zodResolver(recurringExpenseSchema),
    defaultValues: buildDefaults([], [], template),
  })

  const dataRef = useRef({ categories, accounts })
  dataRef.current = { categories, accounts }
  const dataReady = categories.length > 0 && accounts.length > 0

  useEffect(() => {
    if (!open) return
    form.reset(buildDefaults(dataRef.current.categories, dataRef.current.accounts, template))
  }, [open, template, dataReady, form])

  const history = template
    ? priceHistory
        .filter((change) => change.recurringExpenseId === template.id)
        .slice(0, 5)
    : []

  const onSubmit = form.handleSubmit(async (values) => {
    const expectedAmountCents = parseAmountInput(values.expectedAmount)
    if (!expectedAmountCents) return

    const input: RecurringExpenseInput = {
      name: values.name,
      expectedAmountCents,
      categoryId: values.categoryId,
      accountId: values.accountId,
      frequency: values.frequency,
      dueDay: Number(values.dueDay),
      startDate: values.startDate,
      endDate: values.endDate,
      description: values.description ?? null,
      payPeriod: values.payPeriod,
    }

    try {
      if (template) {
        await updateMutation.mutateAsync({ id: template.id, input })
        toast.success('Gasto fijo actualizado.')
      } else {
        await createMutation.mutateAsync(input)
        toast.success('Plantilla creada. Genera las obligaciones del mes cuando quieras.')
      }
      onOpenChange(false)
    } catch (error) {
      toast.error(toErrorMessage(error))
    }
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{template ? 'Editar gasto fijo' : 'Nueva plantilla de gasto fijo'}</DialogTitle>
          <DialogDescription>
            Las obligaciones se crean por mes y no se duplican si vuelves a generarlas.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <FormField label="Nombre" htmlFor="recurring-name" error={form.formState.errors.name?.message}>
            <Controller
              control={form.control}
              name="name"
              render={({ field }) => (
                <Input
                  id="recurring-name"
                  value={field.value}
                  onChange={field.onChange}
                  placeholder="Arriendo, internet, gimnasio…"
                />
              )}
            />
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Valor esperado"
              htmlFor="recurring-amount"
              error={form.formState.errors.expectedAmount?.message}
            >
              <Controller
                control={form.control}
                name="expectedAmount"
                render={({ field }) => (
                  <CurrencyField
                    id="recurring-amount"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                  />
                )}
              />
            </FormField>
            <FormField label="Categoría" htmlFor="recurring-category" error={form.formState.errors.categoryId?.message}>
              <Controller
                control={form.control}
                name="categoryId"
                render={({ field }) => (
                  <CategorySelect
                    id="recurring-category"
                    value={field.value}
                    onChange={field.onChange}
                    categories={categories}
                    kind="expense"
                    includeInactive={Boolean(template)}
                  />
                )}
              />
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Cuenta de pago" htmlFor="recurring-account" error={form.formState.errors.accountId?.message}>
              <Controller
                control={form.control}
                name="accountId"
                render={({ field }) => (
                  <AccountSelect
                    id="recurring-account"
                    value={field.value}
                    onChange={field.onChange}
                    accounts={accounts}
                    includeInactive={Boolean(template)}
                  />
                )}
              />
            </FormField>
            <FormField label="Frecuencia" htmlFor="recurring-frequency" error={form.formState.errors.frequency?.message}>
              <Controller
                control={form.control}
                name="frequency"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="recurring-frequency">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(FREQUENCY_LABELS).map(([value, label]) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>
            <FormField
              label="Quincena responsable"
              htmlFor="recurring-period"
              error={form.formState.errors.payPeriod?.message}
              hint="Se puede cambiar por obligación generada."
            >
              <Controller
                control={form.control}
                name="payPeriod"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="recurring-period">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="mid">Quincena del 15</SelectItem>
                      <SelectItem value="end">Fin de mes</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Día de vencimiento" htmlFor="recurring-due-day" error={form.formState.errors.dueDay?.message}>
              <Controller
                control={form.control}
                name="dueDay"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="recurring-due-day">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="max-h-64">
                      {Array.from({ length: 31 }, (_, index) => (
                        <SelectItem key={index + 1} value={String(index + 1)}>
                          Día {index + 1}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>
            <FormField label="Inicia" htmlFor="recurring-start" error={form.formState.errors.startDate?.message}>
              <Controller
                control={form.control}
                name="startDate"
                render={({ field }) => (
                  <DateField
                    id="recurring-start"
                    value={field.value}
                    onChange={field.onChange}
                  />
                )}
              />
            </FormField>
            <FormField label="Termina (opcional)" htmlFor="recurring-end" error={form.formState.errors.endDate?.message}>
              <Controller
                control={form.control}
                name="endDate"
                render={({ field }) => (
                  <DateField
                    id="recurring-end"
                    value={field.value ?? ''}
                    onChange={field.onChange}
                  />
                )}
              />
            </FormField>
          </div>

          <FormField label="Descripción (opcional)" htmlFor="recurring-description">
            <Controller
              control={form.control}
              name="description"
              render={({ field }) => (
                <Textarea
                  id="recurring-description"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  placeholder="Notas de la obligación"
                  maxLength={300}
                />
              )}
            />
          </FormField>

          {template && history.length > 0 && (
            <div className="rounded-xl border border-border bg-surface/50 p-3">
              <p className="text-xs font-medium text-muted">Historial de valores</p>
              <ul className="mt-1.5 space-y-1 text-[11px] text-subtle">
                {history.map((change) => (
                  <li key={change.id} className="flex items-center justify-between gap-2">
                    <span>{formatDateShort(change.changedAt.slice(0, 10))}</span>
                    <span className="tabular">
                      {change.previousAmountCents === null
                        ? 'Inicial'
                        : formatCOP(change.previousAmountCents)}{' '}
                      → {formatCOP(change.newAmountCents)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="rounded-xl border border-border bg-surface/60 p-3 text-[11px] leading-relaxed text-subtle">
            El día se ajusta al último del mes cuando no existe (por ejemplo, día 31 en febrero).
            Las obligaciones generadas quedan como pendientes hasta que las marques como pagadas.
          </p>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isPending || !dataReady}>
              {isPending && <Loader2 className="size-4 animate-spin" />}
              {template ? 'Guardar cambios' : 'Crear plantilla'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
