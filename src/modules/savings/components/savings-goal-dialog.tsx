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
import { useCreateSavingsGoal, useUpdateSavingsGoal } from '@/hooks/use-savings'
import { GOAL_STATUS_LABELS } from '@/lib/labels'
import { formatCentsForInput, parseAmountInput } from '@/lib/money'
import { toErrorMessage } from '@/lib/utils'
import type { SavingsGoal } from '@/types/domain'
import { savingsGoalFormSchema, type SavingsGoalFormValues } from '../schemas'

function buildDefaults(goal?: SavingsGoal | null): SavingsGoalFormValues {
  return {
    name: goal?.name ?? '',
    description: goal?.description ?? '',
    targetAmount: goal ? formatCentsForInput(goal.targetAmountCents) : '',
    targetDate: goal?.targetDate ?? '',
    accountId: goal?.accountId ?? '',
    status: goal?.status ?? 'active',
  }
}

export function SavingsGoalDialog({
  open,
  onOpenChange,
  goal,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  goal?: SavingsGoal | null
}) {
  const toast = useToast()
  const { data: accounts = [] } = useAccounts()
  const createMutation = useCreateSavingsGoal()
  const updateMutation = useUpdateSavingsGoal()
  const isPending = createMutation.isPending || updateMutation.isPending

  const form = useForm<SavingsGoalFormValues>({
    resolver: zodResolver(savingsGoalFormSchema),
    defaultValues: buildDefaults(goal),
  })

  useEffect(() => {
    if (!open) return
    form.reset(buildDefaults(goal))
  }, [open, goal, form])

  const onSubmit = form.handleSubmit(async (values) => {
    const targetAmountCents = parseAmountInput(values.targetAmount)
    if (!targetAmountCents) return

    const input = {
      name: values.name,
      description: values.description ?? null,
      targetAmountCents,
      targetDate: values.targetDate,
      accountId: values.accountId || null,
      status: values.status,
    }

    try {
      if (goal) {
        await updateMutation.mutateAsync({ id: goal.id, input })
        toast.success('Meta actualizada.')
      } else {
        await createMutation.mutateAsync(input)
        toast.success('Meta creada.')
      }
      onOpenChange(false)
    } catch (error) {
      toast.error(toErrorMessage(error))
    }
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{goal ? 'Editar meta' : 'Nueva meta de ahorro'}</DialogTitle>
          <DialogDescription>
            Asocia una cuenta de ahorro para transferir el dinero realmente; sin cuenta, los
            aportes solo quedan reservados.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <FormField label="Nombre" htmlFor="goal-name" error={form.formState.errors.name?.message}>
            <Controller
              control={form.control}
              name="name"
              render={({ field }) => (
                <Input
                  id="goal-name"
                  value={field.value}
                  onChange={field.onChange}
                  placeholder="Fondo de emergencia, viaje, vivienda…"
                />
              )}
            />
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Valor objetivo"
              htmlFor="goal-target"
              error={form.formState.errors.targetAmount?.message}
            >
              <Controller
                control={form.control}
                name="targetAmount"
                render={({ field }) => (
                  <CurrencyField
                    id="goal-target"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                  />
                )}
              />
            </FormField>
            <FormField
              label="Fecha objetivo (opcional)"
              htmlFor="goal-date"
              error={form.formState.errors.targetDate?.message}
            >
              <Controller
                control={form.control}
                name="targetDate"
                render={({ field }) => (
                  <DateField
                    id="goal-date"
                    value={field.value ?? ''}
                    onChange={field.onChange}
                  />
                )}
              />
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Cuenta de ahorro (opcional)"
              htmlFor="goal-account"
              error={form.formState.errors.accountId?.message}
              hint="Permite transferir aportes a esa cuenta."
            >
              <Controller
                control={form.control}
                name="accountId"
                render={({ field }) => (
                  <AccountSelect
                    id="goal-account"
                    value={field.value}
                    onChange={field.onChange}
                    accounts={accounts}
                    allowNone
                    noneLabel="Sin cuenta (solo reservado)"
                    includeInactive={Boolean(goal)}
                    ariaLabel="Cuenta de ahorro de la meta"
                  />
                )}
              />
            </FormField>

            <FormField label="Estado" htmlFor="goal-status" error={form.formState.errors.status?.message}>
              <Controller
                control={form.control}
                name="status"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="goal-status">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(GOAL_STATUS_LABELS).map(([value, label]) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>
          </div>

          <FormField label="Descripción (opcional)" htmlFor="goal-description">
            <Controller
              control={form.control}
              name="description"
              render={({ field }) => (
                <Textarea
                  id="goal-description"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  placeholder="¿Para qué es esta meta?"
                  maxLength={400}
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
              {goal ? 'Guardar cambios' : 'Crear meta'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
