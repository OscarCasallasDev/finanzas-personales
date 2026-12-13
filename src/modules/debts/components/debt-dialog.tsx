import { useEffect } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm } from 'react-hook-form'
import { Loader2 } from 'lucide-react'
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
import { useCreateDebt, useUpdateDebt } from '@/hooks/use-debts'
import { todayISO } from '@/lib/dates'
import { DEBT_PRIORITY_LABELS } from '@/lib/labels'
import { formatCentsForInput, parseAmountInput, parseAmountOrZero } from '@/lib/money'
import { toErrorMessage } from '@/lib/utils'
import type { Debt } from '@/types/domain'
import { debtFormSchema, type DebtFormValues } from '../schemas'

function buildDefaults(debt?: Debt | null): DebtFormValues {
  return {
    name: debt?.name ?? '',
    creditor: debt?.creditor ?? '',
    initialAmount: debt ? formatCentsForInput(debt.initialAmountCents) : '',
    date: debt?.date ?? todayISO(),
    dueDate: debt?.dueDate ?? '',
    installmentCount: debt?.installmentCount ? String(debt.installmentCount) : '',
    installmentAmount:
      debt?.installmentAmountCents != null
        ? formatCentsForInput(debt.installmentAmountCents)
        : '',
    priority: debt?.priority ?? 'normal',
    description: debt?.description ?? '',
  }
}

export function DebtDialog({
  open,
  onOpenChange,
  debt,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  debt?: Debt | null
}) {
  const toast = useToast()
  const createMutation = useCreateDebt()
  const updateMutation = useUpdateDebt()
  const isPending = createMutation.isPending || updateMutation.isPending

  const form = useForm<DebtFormValues>({
    resolver: zodResolver(debtFormSchema),
    defaultValues: buildDefaults(debt),
  })

  useEffect(() => {
    if (!open) return
    form.reset(buildDefaults(debt))
  }, [open, debt, form])

  const onSubmit = form.handleSubmit(async (values) => {
    const initialAmountCents = parseAmountInput(values.initialAmount)
    if (!initialAmountCents) return

    const installmentAmountCents =
      values.installmentAmount.trim() === ''
        ? null
        : (parseAmountOrZero(values.installmentAmount) ?? null)
    const installmentCount = values.installmentCount.trim()
      ? Number(values.installmentCount)
      : null

    const input = {
      name: values.name,
      creditor: values.creditor ?? null,
      initialAmountCents,
      date: values.date,
      dueDate: values.dueDate,
      installmentCount,
      installmentAmountCents:
        installmentAmountCents !== null && installmentAmountCents > 0
          ? installmentAmountCents
          : null,
      description: values.description ?? null,
      priority: values.priority,
    }

    try {
      if (debt) {
        await updateMutation.mutateAsync({ id: debt.id, input })
        toast.success('Deuda actualizada.')
      } else {
        await createMutation.mutateAsync(input)
        toast.success('Deuda registrada.')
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
          <DialogTitle>{debt ? 'Editar deuda' : 'Nueva deuda'}</DialogTitle>
          <DialogDescription>
            Registra el valor inicial. El saldo pendiente se calcula restando los pagos
            registrados; no se almacena por separado.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Nombre" htmlFor="debt-name" error={form.formState.errors.name?.message}>
              <Controller
                control={form.control}
                name="name"
                render={({ field }) => (
                  <Input
                    id="debt-name"
                    value={field.value}
                    onChange={field.onChange}
                    placeholder="Crédito de consumo, tarjeta…"
                  />
                )}
              />
            </FormField>
            <FormField
              label="Acreedor (opcional)"
              htmlFor="debt-creditor"
              error={form.formState.errors.creditor?.message}
            >
              <Controller
                control={form.control}
                name="creditor"
                render={({ field }) => (
                  <Input
                    id="debt-creditor"
                    value={field.value ?? ''}
                    onChange={field.onChange}
                    placeholder="Banco, persona…"
                  />
                )}
              />
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Valor inicial"
              htmlFor="debt-initial"
              error={form.formState.errors.initialAmount?.message}
            >
              <Controller
                control={form.control}
                name="initialAmount"
                render={({ field }) => (
                  <CurrencyField
                    id="debt-initial"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                  />
                )}
              />
            </FormField>
            <FormField label="Fecha" htmlFor="debt-date" error={form.formState.errors.date?.message}>
              <Controller
                control={form.control}
                name="date"
                render={({ field }) => (
                  <DateField id="debt-date" value={field.value} onChange={field.onChange} />
                )}
              />
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <FormField
              label="N.º de cuotas"
              htmlFor="debt-installments"
              error={form.formState.errors.installmentCount?.message}
            >
              <Controller
                control={form.control}
                name="installmentCount"
                render={({ field }) => (
                  <Input
                    id="debt-installments"
                    value={field.value}
                    onChange={field.onChange}
                    inputMode="numeric"
                    placeholder="Opcional"
                  />
                )}
              />
            </FormField>
            <FormField
              label="Valor de cuota"
              htmlFor="debt-installment-amount"
              error={form.formState.errors.installmentAmount?.message}
            >
              <Controller
                control={form.control}
                name="installmentAmount"
                render={({ field }) => (
                  <CurrencyField
                    id="debt-installment-amount"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                  />
                )}
              />
            </FormField>
            <FormField
              label="Vencimiento"
              htmlFor="debt-due"
              error={form.formState.errors.dueDate?.message}
            >
              <Controller
                control={form.control}
                name="dueDate"
                render={({ field }) => (
                  <DateField
                    id="debt-due"
                    value={field.value ?? ''}
                    onChange={field.onChange}
                  />
                )}
              />
            </FormField>
          </div>

          <FormField
            label="Prioridad"
            htmlFor="debt-priority"
            error={form.formState.errors.priority?.message}
            hint="Ayuda a decidir el orden de pago."
          >
            <Controller
              control={form.control}
              name="priority"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="debt-priority">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(DEBT_PRIORITY_LABELS).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </FormField>

          <FormField label="Descripción (opcional)" htmlFor="debt-description">
            <Controller
              control={form.control}
              name="description"
              render={({ field }) => (
                <Textarea
                  id="debt-description"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  placeholder="Condiciones, notas del crédito…"
                  maxLength={500}
                />
              )}
            />
          </FormField>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2 className="size-4 animate-spin" />}
              {debt ? 'Guardar cambios' : 'Registrar deuda'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
