import { useEffect } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm } from 'react-hook-form'
import { Loader2 } from 'lucide-react'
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
import { useToast } from '@/components/ui/toast'
import { useUpsertBudgetAllocation } from '@/hooks/use-budget-allocations'
import { formatCentsForInput, formatCOP, parseAmountOrZero } from '@/lib/money'
import { toErrorMessage } from '@/lib/utils'
import type { BudgetAllocation, PeriodBudgetRow, PayPeriodRef } from '@/types/domain'
import { budgetAllocationFormSchema, type BudgetAllocationFormValues } from '../schemas'

export function BudgetAllocationDialog({
  open,
  onOpenChange,
  ref: periodRef,
  row,
  allocations,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  ref: PayPeriodRef
  row: PeriodBudgetRow | null
  allocations: readonly BudgetAllocation[]
}) {
  const toast = useToast()
  const mutation = useUpsertBudgetAllocation()
  const otherPeriod = periodRef.period === 'mid' ? 'end' : 'mid'
  const currentAllocation = row
    ? (allocations.find(
        (allocation) =>
          allocation.budgetId === row.budgetId && allocation.period === periodRef.period,
      )?.amountCents ?? 0)
    : 0
  const otherAllocation = row
    ? (allocations.find(
        (allocation) =>
          allocation.budgetId === row.budgetId && allocation.period === otherPeriod,
      )?.amountCents ?? 0)
    : 0
  const maxAllocation = row ? Math.max(0, row.monthlyBudgetCents - otherAllocation) : 0

  const form = useForm<BudgetAllocationFormValues>({
    resolver: zodResolver(budgetAllocationFormSchema),
    defaultValues: { amount: formatCentsForInput(currentAllocation) },
  })

  useEffect(() => {
    if (!open) return
    form.reset({ amount: currentAllocation > 0 ? formatCentsForInput(currentAllocation) : '' })
  }, [open, row?.budgetId, currentAllocation, form])

  const onSubmit = form.handleSubmit(async (values) => {
    if (!row) return
    const amountCents = parseAmountOrZero(values.amount) ?? 0
    if (amountCents > maxAllocation) {
      form.setError('amount', {
        message: `Máximo asignable: ${formatCOP(maxAllocation)}`,
      })
      return
    }
    try {
      await mutation.mutateAsync({
        budgetId: row.budgetId,
        period: periodRef.period,
        amountCents,
      })
      toast.success('Asignación guardada.')
      onOpenChange(false)
    } catch (error) {
      toast.error(toErrorMessage(error))
    }
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Asignar presupuesto · {row?.categoryName ?? ''}</DialogTitle>
          <DialogDescription>
            Distribuye el presupuesto mensual entre la quincena del 15 y el fin de mes.
          </DialogDescription>
        </DialogHeader>

        <div className="mb-4 grid grid-cols-3 gap-2 rounded-xl border border-border bg-surface/60 p-3 text-xs">
          <div>
            <p className="text-subtle">Presupuesto mensual</p>
            <p className="mt-0.5 tabular font-medium">{formatCOP(row?.monthlyBudgetCents ?? 0)}</p>
          </div>
          <div>
            <p className="text-subtle">Otra quincena</p>
            <p className="mt-0.5 tabular font-medium">{formatCOP(otherAllocation)}</p>
          </div>
          <div>
            <p className="text-subtle">Máximo aquí</p>
            <p className="mt-0.5 tabular font-medium text-primary">{formatCOP(maxAllocation)}</p>
          </div>
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          <FormField
            label="Monto para esta quincena"
            htmlFor="allocation-amount"
            error={form.formState.errors.amount?.message}
            hint="Puedes dejarlo en 0 para no asignar nada a esta quincena."
          >
            <Controller
              control={form.control}
              name="amount"
              render={({ field }) => (
                <CurrencyField
                  id="allocation-amount"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                />
              )}
            />
          </FormField>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={mutation.isPending || !row}>
              {mutation.isPending && <Loader2 className="size-4 animate-spin" />}
              Guardar asignación
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
