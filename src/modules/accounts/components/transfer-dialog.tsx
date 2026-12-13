import { useEffect } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm } from 'react-hook-form'
import { ArrowLeftRight, Loader2 } from 'lucide-react'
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
import { Input, Textarea } from '@/components/ui/input'
import { useToast } from '@/components/ui/toast'
import { useCreateTransfer } from '@/hooks/use-transactions'
import { todayISO } from '@/lib/dates'
import { formatCOP, parseAmountInput } from '@/lib/money'
import { toErrorMessage } from '@/lib/utils'
import type { Account } from '@/types/domain'
import { transferFormSchema, type TransferFormValues } from '@/modules/transactions/schemas'

function buildDefaults(accounts: readonly Account[], fromAccountId?: string): TransferFormValues {
  const active = accounts.filter((account) => account.isActive)
  const from = fromAccountId ?? active[0]?.id ?? ''
  const to = active.find((account) => account.id !== from)?.id ?? ''
  return {
    fromAccountId: from,
    toAccountId: to,
    amount: '',
    date: todayISO(),
    name: '',
    description: '',
  }
}

export function TransferDialog({
  open,
  onOpenChange,
  accounts,
  balances,
  defaultFromAccountId,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  accounts: readonly Account[]
  balances: Map<string, number>
  defaultFromAccountId?: string
}) {
  const toast = useToast()
  const mutation = useCreateTransfer()
  const activeAccounts = accounts.filter((account) => account.isActive)

  const form = useForm<TransferFormValues>({
    resolver: zodResolver(transferFormSchema),
    defaultValues: buildDefaults(accounts, defaultFromAccountId),
  })

  useEffect(() => {
    if (!open) return
    form.reset(buildDefaults(accounts, defaultFromAccountId))
  }, [open, defaultFromAccountId])

  const fromAccountId = form.watch('fromAccountId')
  const amount = form.watch('amount')
  const fromBalance = balances.get(fromAccountId) ?? 0
  const amountCents = parseAmountInput(amount) ?? 0
  const insufficient = amountCents > 0 && amountCents > fromBalance

  const onSubmit = form.handleSubmit(async (values) => {
    const amountCentsValue = parseAmountInput(values.amount)
    if (!amountCentsValue) return
    try {
      await mutation.mutateAsync({
        fromAccountId: values.fromAccountId,
        toAccountId: values.toAccountId,
        amountCents: amountCentsValue,
        date: values.date,
        name: values.name?.trim() ? values.name : undefined,
        description: values.description ?? undefined,
      })
      toast.success('Transferencia registrada. No afecta ingresos ni gastos.')
      onOpenChange(false)
    } catch (error) {
      toast.error(toErrorMessage(error))
    }
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Transferir entre cuentas</DialogTitle>
          <DialogDescription>
            Mueve dinero de una cuenta a otra en una sola operación atómica. No cuenta como
            ingreso ni como gasto.
          </DialogDescription>
        </DialogHeader>

        {activeAccounts.length < 2 && (
          <p className="mb-4 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
            Necesitas al menos dos cuentas activas para transferir.
          </p>
        )}

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Valor" htmlFor="transfer-amount" error={form.formState.errors.amount?.message}>
              <Controller
                control={form.control}
                name="amount"
                render={({ field }) => (
                  <CurrencyField
                    id="transfer-amount"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    invalid={Boolean(form.formState.errors.amount)}
                  />
                )}
              />
            </FormField>
            <FormField label="Fecha" htmlFor="transfer-date" error={form.formState.errors.date?.message}>
              <Controller
                control={form.control}
                name="date"
                render={({ field }) => (
                  <DateField
                    id="transfer-date"
                    value={field.value}
                    onChange={field.onChange}
                  />
                )}
              />
            </FormField>
          </div>

          <FormField
            label="Desde"
            htmlFor="transfer-from"
            error={form.formState.errors.fromAccountId?.message}
            hint={`Saldo disponible: ${formatCOP(fromBalance)}`}
          >
            <Controller
              control={form.control}
              name="fromAccountId"
              render={({ field }) => (
                <AccountSelect
                  id="transfer-from"
                  value={field.value}
                  onChange={field.onChange}
                  accounts={accounts}
                  ariaLabel="Cuenta de origen"
                />
              )}
            />
          </FormField>

          <FormField
            label="Hacia"
            htmlFor="transfer-to"
            error={form.formState.errors.toAccountId?.message}
          >
            <Controller
              control={form.control}
              name="toAccountId"
              render={({ field }) => (
                <AccountSelect
                  id="transfer-to"
                  value={field.value}
                  onChange={field.onChange}
                  accounts={accounts}
                  ariaLabel="Cuenta de destino"
                />
              )}
            />
          </FormField>

          {insufficient && (
            <p className="rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
              El valor supera el saldo actual de la cuenta de origen ({formatCOP(fromBalance)}).
              Puedes continuar, pero el saldo quedará negativo.
            </p>
          )}

          <FormField label="Nombre (opcional)" htmlFor="transfer-name">
            <Controller
              control={form.control}
              name="name"
              render={({ field }) => (
                <Input
                  id="transfer-name"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  placeholder="Transferencia"
                  maxLength={120}
                />
              )}
            />
          </FormField>

          <FormField label="Descripción (opcional)" htmlFor="transfer-description">
            <Controller
              control={form.control}
              name="description"
              render={({ field }) => (
                <Textarea
                  id="transfer-description"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  placeholder="Motivo o nota de la transferencia"
                  maxLength={300}
                />
              )}
            />
          </FormField>

          <p className="flex items-start gap-2 rounded-xl border border-border bg-surface/60 p-2.5 text-[11px] text-subtle">
            <ArrowLeftRight className="mt-0.5 size-3.5 shrink-0 text-info" />
            El patrimonio total no cambia: sale de una cuenta y entra en otra.
          </p>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={mutation.isPending || activeAccounts.length < 2}>
              {mutation.isPending && <Loader2 className="size-4 animate-spin" />}
              Transferir
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
