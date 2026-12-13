import { useEffect } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm } from 'react-hook-form'
import { AlertTriangle, Loader2 } from 'lucide-react'
import { CurrencyField, FormField } from '@/components/shared/form-fields'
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
import { useUpsertPayPeriodPlan } from '@/hooks/use-pay-period-plans'
import { formatCentsForInput, formatCOP, parseAmountOrZero } from '@/lib/money'
import { toErrorMessage } from '@/lib/utils'
import type { PayPeriodPlan, PayPeriodRef } from '@/types/domain'
import { periodPlanFormSchema, type PeriodPlanFormValues } from '../schemas'

function monthFirstDay(ref: PayPeriodRef): string {
  return `${ref.year}-${String(ref.month).padStart(2, '0')}-01`
}

function buildDefaults(plan?: PayPeriodPlan | null): PeriodPlanFormValues {
  return {
    expectedIncome:
      plan?.expectedIncomeOverrideCents != null
        ? formatCentsForInput(plan.expectedIncomeOverrideCents)
        : '',
    plannedSavings:
      plan && plan.plannedSavingsCents > 0 ? formatCentsForInput(plan.plannedSavingsCents) : '',
    notes: plan?.notes ?? '',
  }
}

export function PeriodPlanDialog({
  open,
  onOpenChange,
  ref: periodRef,
  plan,
  availableBeforeSavingsCents,
  label,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  ref: PayPeriodRef
  plan?: PayPeriodPlan | null
  availableBeforeSavingsCents: number
  label: string
}) {
  const toast = useToast()
  const mutation = useUpsertPayPeriodPlan()
  const form = useForm<PeriodPlanFormValues>({
    resolver: zodResolver(periodPlanFormSchema),
    defaultValues: buildDefaults(plan),
  })

  useEffect(() => {
    if (!open) return
    form.reset(buildDefaults(plan))
  }, [open, plan, form])

  const onSubmit = form.handleSubmit(async (values) => {
    const expectedText = values.expectedIncome.trim()
    const expectedIncomeOverrideCents =
      expectedText === '' ? null : parseAmountOrZero(values.expectedIncome)
    const plannedSavingsCents = parseAmountOrZero(values.plannedSavings) ?? 0

    if (expectedIncomeOverrideCents === null && expectedText !== '') {
      form.setError('expectedIncome', { message: 'Monto inválido' })
      return
    }

    try {
      await mutation.mutateAsync({
        periodMonth: monthFirstDay(periodRef),
        period: periodRef.period,
        expectedIncomeOverrideCents,
        plannedSavingsCents,
        notes: values.notes ?? null,
      })
      toast.success('Plan de la quincena guardado.')
      onOpenChange(false)
    } catch (error) {
      toast.error(toErrorMessage(error))
    }
  })

  const planned = parseAmountOrZero(form.watch('plannedSavings')) ?? 0
  const exceedsAvailable = planned > Math.max(0, availableBeforeSavingsCents)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Planificar quincena</DialogTitle>
          <DialogDescription>{label}</DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <FormField
            label="Ingreso esperado (opcional)"
            htmlFor="plan-income"
            error={form.formState.errors.expectedIncome?.message}
            hint="Déjalo vacío para usar los ingresos planificados configurados."
          >
            <Controller
              control={form.control}
              name="expectedIncome"
              render={({ field }) => (
                <CurrencyField
                  id="plan-income"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                />
              )}
            />
          </FormField>

          <FormField
            label="Meta de ahorro de esta quincena"
            htmlFor="plan-savings"
            error={form.formState.errors.plannedSavings?.message}
            hint={`Disponible antes de ahorro: ${formatCOP(Math.max(0, availableBeforeSavingsCents))}`}
          >
            <Controller
              control={form.control}
              name="plannedSavings"
              render={({ field }) => (
                <CurrencyField
                  id="plan-savings"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                />
              )}
            />
          </FormField>

          {exceedsAvailable && (
            <div className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/[0.06] p-3 text-[11px] leading-relaxed text-warning">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
              La meta de ahorro supera el dinero disponible antes de ahorrar. Puedes guardarla,
              pero primero cubre tus obligaciones.
            </div>
          )}

          <FormField label="Notas (opcional)" htmlFor="plan-notes">
            <Controller
              control={form.control}
              name="notes"
              render={({ field }) => (
                <Textarea
                  id="plan-notes"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  placeholder="Decisiones de esta quincena"
                  maxLength={500}
                />
              )}
            />
          </FormField>

          <p className="rounded-xl border border-border bg-surface/60 p-3 text-[11px] leading-relaxed text-subtle">
            No se asigna automáticamente el 20% de ahorro. El sistema muestra primero las
            obligaciones y el disponible; luego tú decides la meta.
          </p>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending && <Loader2 className="size-4 animate-spin" />}
              Guardar plan
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
