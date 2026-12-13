import { useEffect } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm } from 'react-hook-form'
import { Loader2 } from 'lucide-react'
import { AccountSelect } from '@/components/shared/entity-selects'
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
import { Textarea } from '@/components/ui/input'
import { useToast } from '@/components/ui/toast'
import { useAccounts } from '@/hooks/use-accounts'
import { useAddDebtPayment } from '@/hooks/use-debts'
import { todayISO } from '@/lib/dates'
import { formatCentsForInput, formatCOP, parseAmountInput } from '@/lib/money'
import { toErrorMessage } from '@/lib/utils'
import type { Debt, DebtProgress } from '@/types/domain'
import { debtPaymentFormSchema, type DebtPaymentFormValues } from '../schemas'

function buildDefaults(accounts: Array<{ id: string; isActive: boolean }>): DebtPaymentFormValues {
  return {
    amount: '',
    date: todayISO(),
    accountId: accounts.find((account) => account.isActive)?.id ?? '',
    note: '',
  }
}

export function DebtPaymentDialog({
  open,
  onOpenChange,
  debt,
  progress,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  debt: Debt | null
  progress: DebtProgress | null
}) {
  const toast = useToast()
  const { data: accounts = [] } = useAccounts()
  const mutation = useAddDebtPayment()

  const form = useForm<DebtPaymentFormValues>({
    resolver: zodResolver(debtPaymentFormSchema),
    defaultValues: buildDefaults([]),
  })

  useEffect(() => {
    if (!open) return
    form.reset(buildDefaults(accounts))
  }, [open, accounts, form])

  const outstandingCents = progress?.outstandingCents ?? 0

  const onSubmit = form.handleSubmit(async (values) => {
    if (!debt) return
    const amountCents = parseAmountInput(values.amount)
    if (!amountCents) return

    if (amountCents > outstandingCents) {
      form.setError('amount', {
        message: `El pago supera el saldo pendiente (${formatCOP(outstandingCents)}).`,
      })
      return
    }

    try {
      await mutation.mutateAsync({
        debtId: debt.id,
        amountCents,
        date: values.date,
        accountId: values.accountId,
        note: values.note ?? null,
      })
      toast.success('Pago registrado. Se descontó del saldo y quedó como gasto pagado.')
      onOpenChange(false)
    } catch (error) {
      toast.error(toErrorMessage(error))
    }
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Registrar pago · {debt?.name ?? ''}</DialogTitle>
          <DialogDescription>
            {`Saldo pendiente: ${formatCOP(outstandingCents)}. El pago crea un gasto pagado y reduce la deuda en una sola operación.`}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <FormField
            label="Valor del pago"
            htmlFor="payment-amount"
            error={form.formState.errors.amount?.message}
          >
            <Controller
              control={form.control}
              name="amount"
              render={({ field }) => (
                <CurrencyField
                  id="payment-amount"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  autoFocus
                />
              )}
            />
            <div className="flex justify-end">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-[11px]"
                onClick={() => form.setValue('amount', formatCentsForInput(outstandingCents))}
              >
                Usar saldo total ({formatCOP(outstandingCents)})
              </Button>
            </div>
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Fecha" htmlFor="payment-date" error={form.formState.errors.date?.message}>
              <Controller
                control={form.control}
                name="date"
                render={({ field }) => (
                  <DateField id="payment-date" value={field.value} onChange={field.onChange} />
                )}
              />
            </FormField>
            <FormField
              label="Cuenta de pago"
              htmlFor="payment-account"
              error={form.formState.errors.accountId?.message}
            >
              <Controller
                control={form.control}
                name="accountId"
                render={({ field }) => (
                  <AccountSelect
                    id="payment-account"
                    value={field.value}
                    onChange={field.onChange}
                    accounts={accounts}
                  />
                )}
              />
            </FormField>
          </div>

          <FormField label="Nota (opcional)" htmlFor="payment-note">
            <Controller
              control={form.control}
              name="note"
              render={({ field }) => (
                <Textarea
                  id="payment-note"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  placeholder="Detalle del pago"
                  maxLength={300}
                />
              )}
            />
          </FormField>

          {accounts.filter((account) => account.isActive).length === 0 && (
            <p className="rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
              Necesitas una cuenta activa para registrar el pago y su gasto asociado.
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={mutation.isPending || outstandingCents <= 0}>
              {mutation.isPending && <Loader2 className="size-4 animate-spin" />}
              Registrar pago
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
