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
import { Input } from '@/components/ui/input'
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
import {
  useCreateIncomeSchedule,
  useUpdateIncomeSchedule,
} from '@/hooks/use-income-schedules'
import { todayISO } from '@/lib/dates'
import { formatCentsForInput, parseAmountInput } from '@/lib/money'
import { cn, toErrorMessage } from '@/lib/utils'
import type { Account, Category, IncomeSchedule } from '@/types/domain'
import type { IncomeDayRule } from '@/types/database'
import type { IncomeScheduleInput } from '@/services/income-schedules.service'
import { incomeScheduleFormSchema, type IncomeScheduleFormValues } from '../schemas'

function firstOfMonth(): string {
  return `${todayISO().slice(0, 7)}-01`
}

function buildDefaults(
  categories: readonly Category[],
  accounts: readonly Account[],
  schedule?: IncomeSchedule | null,
): IncomeScheduleFormValues {
  return {
    name: schedule?.name ?? '',
    amount: schedule ? formatCentsForInput(schedule.amountCents) : '',
    dayRule: schedule?.dayRule ?? 'day_15',
    categoryId:
      schedule?.categoryId ??
      categories.find((category) => category.kind === 'income' && category.isActive)?.id ??
      '',
    accountId: schedule?.accountId ?? accounts.find((account) => account.isActive)?.id ?? '',
    isActive: schedule?.isActive ?? true,
    startDate: schedule?.startDate ?? firstOfMonth(),
    endDate: schedule?.endDate ?? '',
  }
}

export function IncomeScheduleDialog({
  open,
  onOpenChange,
  schedule,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  schedule?: IncomeSchedule | null
}) {
  const toast = useToast()
  const { data: categories = [] } = useCategories()
  const { data: accounts = [] } = useAccounts()
  const createMutation = useCreateIncomeSchedule()
  const updateMutation = useUpdateIncomeSchedule()
  const isPending = createMutation.isPending || updateMutation.isPending

  const form = useForm<IncomeScheduleFormValues>({
    resolver: zodResolver(incomeScheduleFormSchema),
    defaultValues: buildDefaults([], [], schedule),
  })

  const dataRef = useRef({ categories, accounts })
  dataRef.current = { categories, accounts }
  const dataReady = categories.length > 0 && accounts.length > 0

  useEffect(() => {
    if (!open) return
    form.reset(
      buildDefaults(dataRef.current.categories, dataRef.current.accounts, schedule),
    )
  }, [open, schedule, dataReady])

  const onSubmit = form.handleSubmit(async (values) => {
    const amountCents = parseAmountInput(values.amount)
    if (!amountCents) return
    const input: IncomeScheduleInput = {
      name: values.name,
      amountCents,
      dayRule: values.dayRule,
      categoryId: values.categoryId,
      accountId: values.accountId,
      isActive: values.isActive,
      startDate: values.startDate,
      endDate: values.endDate ? values.endDate : null,
    }
    try {
      if (schedule) {
        await updateMutation.mutateAsync({ id: schedule.id, input })
        toast.success('Ingreso planificado actualizado.')
      } else {
        await createMutation.mutateAsync(input)
        toast.success('Ingreso planificado creado.')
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
          <DialogTitle>{schedule ? 'Editar ingreso planificado' : 'Nuevo ingreso planificado'}</DialogTitle>
          <DialogDescription>
            Es una previsión: no se cuenta como dinero recibido hasta que registres el ingreso.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <FormField label="Nombre" htmlFor="schedule-name" error={form.formState.errors.name?.message}>
            <Controller
              control={form.control}
              name="name"
              render={({ field }) => (
                <Input
                  id="schedule-name"
                  value={field.value}
                  onChange={field.onChange}
                  placeholder="Salario quincena 15"
                />
              )}
            />
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Valor" htmlFor="schedule-amount" error={form.formState.errors.amount?.message}>
              <Controller
                control={form.control}
                name="amount"
                render={({ field }) => (
                  <CurrencyField
                    id="schedule-amount"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                  />
                )}
              />
            </FormField>
            <FormField label="Día de pago" htmlFor="schedule-day" error={form.formState.errors.dayRule?.message}>
              <Controller
                control={form.control}
                name="dayRule"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={(value) => field.onChange(value as IncomeDayRule)}
                  >
                    <SelectTrigger id="schedule-day">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="day_15">Día 15</SelectItem>
                      <SelectItem value="last_day">Último día del mes</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Categoría" htmlFor="schedule-category" error={form.formState.errors.categoryId?.message}>
              <Controller
                control={form.control}
                name="categoryId"
                render={({ field }) => (
                  <CategorySelect
                    id="schedule-category"
                    value={field.value}
                    onChange={field.onChange}
                    categories={categories}
                    kind="income"
                    includeInactive={Boolean(schedule)}
                  />
                )}
              />
            </FormField>
            <FormField label="Cuenta" htmlFor="schedule-account" error={form.formState.errors.accountId?.message}>
              <Controller
                control={form.control}
                name="accountId"
                render={({ field }) => (
                  <AccountSelect
                    id="schedule-account"
                    value={field.value}
                    onChange={field.onChange}
                    accounts={accounts}
                    includeInactive={Boolean(schedule)}
                  />
                )}
              />
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Inicia" htmlFor="schedule-start" error={form.formState.errors.startDate?.message}>
              <Controller
                control={form.control}
                name="startDate"
                render={({ field }) => (
                  <DateField id="schedule-start" value={field.value} onChange={field.onChange} />
                )}
              />
            </FormField>
            <FormField label="Termina (opcional)" htmlFor="schedule-end" error={form.formState.errors.endDate?.message}>
              <Controller
                control={form.control}
                name="endDate"
                render={({ field }) => (
                  <DateField id="schedule-end" value={field.value ?? ''} onChange={field.onChange} />
                )}
              />
            </FormField>
          </div>

          <Controller
            control={form.control}
            name="isActive"
            render={({ field }) => (
              <button
                type="button"
                onClick={() => field.onChange(!field.value)}
                aria-pressed={field.value}
                className={cn(
                  'flex w-full items-center justify-between rounded-xl border px-3 py-2 text-sm',
                  field.value
                    ? 'border-primary/30 bg-primary/[0.06] text-foreground'
                    : 'border-border bg-surface text-muted',
                )}
              >
                <span>Ingreso activo en la planificación</span>
                <span className={field.value ? 'text-primary' : 'text-subtle'}>
                  {field.value ? 'Sí' : 'Pausado'}
                </span>
              </button>
            )}
          />

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isPending || !dataReady}>
              {isPending && <Loader2 className="size-4 animate-spin" />}
              {schedule ? 'Guardar cambios' : 'Crear ingreso'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
