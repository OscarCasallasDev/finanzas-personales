import { useEffect } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm } from 'react-hook-form'
import { ArrowLeftRight, Loader2, PiggyBank } from 'lucide-react'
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
import { useAddSavingsContribution } from '@/hooks/use-savings'
import { todayISO } from '@/lib/dates'
import { formatCOP, parseAmountInput } from '@/lib/money'
import { toErrorMessage } from '@/lib/utils'
import type { SavingsGoal, SavingsGoalProgress } from '@/types/domain'
import { contributionFormSchema, type ContributionFormValues } from '../schemas'

function buildDefaults(): ContributionFormValues {
  return { amount: '', date: todayISO(), accountId: '', note: '' }
}

export function ContributionDialog({
  open,
  onOpenChange,
  goal,
  progress,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  goal: SavingsGoal | null
  progress: SavingsGoalProgress | null
}) {
  const toast = useToast()
  const { data: accounts = [] } = useAccounts()
  const mutation = useAddSavingsContribution()

  const form = useForm<ContributionFormValues>({
    resolver: zodResolver(contributionFormSchema),
    defaultValues: buildDefaults(),
  })

  useEffect(() => {
    if (!open) return
    form.reset(buildDefaults())
  }, [open, goal, form])

  const hasSavingsAccount = Boolean(goal?.accountId)
  const eligibleAccounts = accounts.filter(
    (account) => account.isActive && account.id !== goal?.accountId,
  )

  const onSubmit = form.handleSubmit(async (values) => {
    if (!goal) return
    const amountCents = parseAmountInput(values.amount)
    if (!amountCents) return

    try {
      await mutation.mutateAsync({
        goalId: goal.id,
        amountCents,
        date: values.date,
        accountId: values.accountId || null,
        note: values.note ?? null,
      })
      toast.success(
        values.accountId
          ? 'Aporte registrado y transferido a la cuenta de ahorro.'
          : 'Aporte reservado registrado (sin mover saldos).',
      )
      onOpenChange(false)
    } catch (error) {
      toast.error(toErrorMessage(error))
    }
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Aportar a {goal?.name ?? 'la meta'}</DialogTitle>
          <DialogDescription>
            {progress
              ? `Acumulado ${formatCOP(progress.contributedCents)} de ${formatCOP(goal?.targetAmountCents ?? 0)} · Restante ${formatCOP(progress.remainingCents)}`
              : 'Registra un aporte para esta meta.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Valor" htmlFor="contribution-amount" error={form.formState.errors.amount?.message}>
              <Controller
                control={form.control}
                name="amount"
                render={({ field }) => (
                  <CurrencyField
                    id="contribution-amount"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    autoFocus
                  />
                )}
              />
            </FormField>
            <FormField label="Fecha" htmlFor="contribution-date" error={form.formState.errors.date?.message}>
              <Controller
                control={form.control}
                name="date"
                render={({ field }) => (
                  <DateField
                    id="contribution-date"
                    value={field.value}
                    onChange={field.onChange}
                  />
                )}
              />
            </FormField>
          </div>

          <FormField
            label="Cuenta de origen"
            htmlFor="contribution-account"
            hint={
              hasSavingsAccount
                ? 'Si eliges una cuenta, el dinero se transfiere realmente a la cuenta de la meta.'
                : 'La meta no tiene cuenta asociada: este aporte quedará solo reservado.'
            }
          >
            <Controller
              control={form.control}
              name="accountId"
              render={({ field }) => (
                <AccountSelect
                  id="contribution-account"
                  value={field.value}
                  onChange={field.onChange}
                  accounts={eligibleAccounts}
                  allowNone
                  noneLabel="Solo reservar (sin transferir)"
                  disabled={!hasSavingsAccount}
                  ariaLabel="Cuenta de origen del aporte"
                />
              )}
            />
          </FormField>

          <FormField label="Nota (opcional)" htmlFor="contribution-note">
            <Controller
              control={form.control}
              name="note"
              render={({ field }) => (
                <Textarea
                  id="contribution-note"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  placeholder="Detalle del aporte"
                  maxLength={300}
                />
              )}
            />
          </FormField>

          <p className="flex items-start gap-2 rounded-xl border border-border bg-surface/60 p-2.5 text-[11px] leading-relaxed text-subtle">
            {hasSavingsAccount ? (
              <>
                <ArrowLeftRight className="mt-0.5 size-3.5 shrink-0 text-info" />
                Si eliges cuenta de origen, se crea una transferencia interna. No es un gasto ni
                un ingreso, y el patrimonio total no cambia.
              </>
            ) : (
              <>
                <PiggyBank className="mt-0.5 size-3.5 shrink-0 text-primary" />
                El aporte reservado no mueve el saldo de ninguna cuenta, pero sí cuenta para el
                progreso y el ahorro del período.
              </>
            )}
          </p>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={mutation.isPending || !goal}>
              {mutation.isPending && <Loader2 className="size-4 animate-spin" />}
              Registrar aporte
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
