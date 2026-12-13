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
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/components/ui/toast'
import { useCreateAccount, useUpdateAccount } from '@/hooks/use-accounts'
import { todayISO } from '@/lib/dates'
import { ACCOUNT_TYPE_LABELS } from '@/lib/labels'
import { formatCentsForInput, parseAmountOrZero } from '@/lib/money'
import { toErrorMessage } from '@/lib/utils'
import type { Account } from '@/types/domain'
import { accountFormSchema, type AccountFormValues } from '../schemas'

function buildDefaults(account?: Account | null): AccountFormValues {
  return {
    name: account?.name ?? '',
    type: account?.type ?? 'cash',
    initialBalance: account ? formatCentsForInput(account.initialBalanceCents) : '',
    initialBalanceDate: account?.initialBalanceDate ?? todayISO(),
  }
}

export function AccountDialog({
  open,
  onOpenChange,
  account,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  account?: Account | null
}) {
  const toast = useToast()
  const createMutation = useCreateAccount()
  const updateMutation = useUpdateAccount()
  const isPending = createMutation.isPending || updateMutation.isPending

  const form = useForm<AccountFormValues>({
    resolver: zodResolver(accountFormSchema),
    defaultValues: buildDefaults(account),
  })

  useEffect(() => {
    if (!open) return
    form.reset(buildDefaults(account))
  }, [open, account, form])

  const onSubmit = form.handleSubmit(async (values) => {
    const initialBalanceCents = parseAmountOrZero(values.initialBalance)
    if (initialBalanceCents === null) return

    try {
      if (account) {
        await updateMutation.mutateAsync({
          id: account.id,
          input: {
            name: values.name,
            type: values.type,
            initialBalanceCents,
            initialBalanceDate: values.initialBalanceDate,
          },
        })
        toast.success('Cuenta actualizada.')
      } else {
        await createMutation.mutateAsync({
          name: values.name,
          type: values.type,
          initialBalanceCents,
          initialBalanceDate: values.initialBalanceDate,
        })
        toast.success('Cuenta creada.')
      }
      onOpenChange(false)
    } catch (error) {
      toast.error(toErrorMessage(error))
    }
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{account ? 'Editar cuenta' : 'Nueva cuenta'}</DialogTitle>
          <DialogDescription>
            El saldo actual se calcula con el saldo inicial y los movimientos confirmados.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <FormField label="Nombre" htmlFor="account-name" error={form.formState.errors.name?.message}>
            <Controller
              control={form.control}
              name="name"
              render={({ field }) => (
                <Input
                  id="account-name"
                  value={field.value}
                  onChange={field.onChange}
                  placeholder="Nequi, Davivienda, Efectivo…"
                />
              )}
            />
          </FormField>

          <FormField label="Tipo" htmlFor="account-type" error={form.formState.errors.type?.message}>
            <Controller
              control={form.control}
              name="type"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="account-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(ACCOUNT_TYPE_LABELS).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Saldo inicial"
              htmlFor="account-initial"
              error={form.formState.errors.initialBalance?.message}
              hint="Puede ser 0"
            >
              <Controller
                control={form.control}
                name="initialBalance"
                render={({ field }) => (
                  <CurrencyField
                    id="account-initial"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                  />
                )}
              />
            </FormField>
            <FormField
              label="Fecha del saldo"
              htmlFor="account-date"
              error={form.formState.errors.initialBalanceDate?.message}
            >
              <Controller
                control={form.control}
                name="initialBalanceDate"
                render={({ field }) => (
                  <DateField
                    id="account-date"
                    value={field.value}
                    onChange={field.onChange}
                  />
                )}
              />
            </FormField>
          </div>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2 className="size-4 animate-spin" />}
              {account ? 'Guardar cambios' : 'Crear cuenta'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
