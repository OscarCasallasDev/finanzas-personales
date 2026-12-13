import { useEffect } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm } from 'react-hook-form'
import { Loader2 } from 'lucide-react'
import { z } from 'zod'
import { AccountSelect } from '@/components/shared/entity-selects'
import { CurrencyField, DateField, FormField } from '@/components/shared/form-fields'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useToast } from '@/components/ui/toast'
import { useAccounts } from '@/hooks/use-accounts'
import { useSettleObligation } from '@/hooks/use-transactions'
import { dueDateLabel, formatDateShort, todayISO } from '@/lib/dates'
import { amountInputSchema, isoDateSchema } from '@/lib/validation'
import { formatCentsForInput, formatCOP, parseAmountInput } from '@/lib/money'
import { toErrorMessage } from '@/lib/utils'
import type { Transaction } from '@/types/domain'
import { OBLIGATION_STATE_LABELS, obligationState } from '@/domain/pay-periods'

const paymentSchema = z.object({
  paidDate: isoDateSchema,
  amount: amountInputSchema,
  accountId: z.string().min(1, 'Selecciona la cuenta de pago'),
})

type PaymentFormValues = z.infer<typeof paymentSchema>

function buildDefaults(transaction: Transaction | null): PaymentFormValues {
  return {
    paidDate: todayISO(),
    amount: transaction
      ? formatCentsForInput(transaction.expectedAmountCents ?? transaction.amountCents)
      : '',
    accountId: transaction?.accountId ?? '',
  }
}

export function ObligationPaymentDialog({
  open,
  onOpenChange,
  transaction,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  transaction: Transaction | null
}) {
  const toast = useToast()
  const { data: accounts = [] } = useAccounts()
  const mutation = useSettleObligation()
  const form = useForm<PaymentFormValues>({
    resolver: zodResolver(paymentSchema),
    defaultValues: buildDefaults(transaction),
  })

  useEffect(() => {
    if (!open) return
    form.reset(buildDefaults(transaction))
  }, [open, transaction, form])

  const onSubmit = form.handleSubmit(async (values) => {
    if (!transaction) return
    const amountCents = parseAmountInput(values.amount)
    if (!amountCents) return
    try {
      await mutation.mutateAsync({
        transaction,
        paidDate: values.paidDate,
        amountCents,
        accountId: values.accountId || transaction.accountId,
      })
      toast.success('Obligación pagada y registrada como gasto real.')
      onOpenChange(false)
    } catch (error) {
      toast.error(toErrorMessage(error))
    }
  })

  const state = transaction ? obligationState(transaction) : 'pending'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Registrar pago · {transaction?.name ?? ''}</DialogTitle>
          <DialogDescription>
            Guarda la fecha real, el valor efectivamente pagado y la cuenta. La obligación se
            convierte en un gasto confirmado una sola vez.
          </DialogDescription>
        </DialogHeader>

        {transaction && (
          <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface/60 p-3 text-xs text-muted">
            <Badge variant={state === 'overdue' ? 'expense' : state === 'due_soon' ? 'warning' : 'outline'}>
              {OBLIGATION_STATE_LABELS[state]}
            </Badge>
            <span>Vence {formatDateShort(transaction.dueDate ?? transaction.date)}</span>
            <span className="text-subtle">·</span>
            <span>{dueDateLabel(transaction.dueDate ?? transaction.date)}</span>
            <span className="ml-auto tabular text-foreground">
              Esperado {formatCOP(transaction.expectedAmountCents ?? transaction.amountCents)}
            </span>
          </div>
        )}

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Fecha real de pago" htmlFor="obligation-paid-date" error={form.formState.errors.paidDate?.message}>
              <Controller
                control={form.control}
                name="paidDate"
                render={({ field }) => (
                  <DateField
                    id="obligation-paid-date"
                    value={field.value}
                    onChange={field.onChange}
                  />
                )}
              />
            </FormField>
            <FormField label="Valor pagado" htmlFor="obligation-paid-amount" error={form.formState.errors.amount?.message}>
              <Controller
                control={form.control}
                name="amount"
                render={({ field }) => (
                  <CurrencyField
                    id="obligation-paid-amount"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                  />
                )}
              />
            </FormField>
          </div>

          <FormField label="Cuenta utilizada" htmlFor="obligation-paid-account" error={form.formState.errors.accountId?.message}>
            <Controller
              control={form.control}
              name="accountId"
              render={({ field }) => (
                <AccountSelect
                  id="obligation-paid-account"
                  value={field.value}
                  onChange={field.onChange}
                  accounts={accounts}
                />
              )}
            />
          </FormField>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={mutation.isPending || !transaction}>
              {mutation.isPending && <Loader2 className="size-4 animate-spin" />}
              Confirmar pago
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
