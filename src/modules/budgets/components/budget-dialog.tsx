import { useEffect, useRef } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm } from 'react-hook-form'
import { Loader2 } from 'lucide-react'
import { CategorySelect } from '@/components/shared/entity-selects'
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
import { useCategories } from '@/hooks/use-categories'
import { useUpsertBudget } from '@/hooks/use-budgets'
import { usePeriod } from '@/hooks/use-period'
import { periodLabel } from '@/lib/dates'
import { formatCentsForInput, parseAmountInput } from '@/lib/money'
import { toErrorMessage } from '@/lib/utils'
import type { BudgetProgress, Category } from '@/types/domain'
import { budgetFormSchema, type BudgetFormValues } from '../schemas'

function buildDefaults(
  categories: readonly Category[],
  budget?: BudgetProgress | null,
): BudgetFormValues {
  return {
    categoryId:
      budget?.categoryId ??
      categories.find((category) => category.kind === 'expense' && category.isActive)?.id ??
      '',
    amount: budget ? formatCentsForInput(budget.budgetCents) : '',
  }
}

export function BudgetDialog({
  open,
  onOpenChange,
  budget,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  budget?: BudgetProgress | null
}) {
  const { period } = usePeriod()
  const toast = useToast()
  const { data: categories = [] } = useCategories()
  const upsertMutation = useUpsertBudget()

  const form = useForm<BudgetFormValues>({
    resolver: zodResolver(budgetFormSchema),
    defaultValues: buildDefaults([], budget),
  })

  const dataRef = useRef(categories)
  dataRef.current = categories
  const dataReady = categories.length > 0

  useEffect(() => {
    if (!open) return
    form.reset(buildDefaults(dataRef.current, budget))
  }, [open, budget, dataReady, form])

  const onSubmit = form.handleSubmit(async (values) => {
    const amountCents = parseAmountInput(values.amount)
    if (!amountCents) return

    try {
      await upsertMutation.mutateAsync({
        year: period.year,
        month: period.month,
        categoryId: values.categoryId,
        amountCents,
      })
      toast.success('Presupuesto guardado.')
      onOpenChange(false)
    } catch (error) {
      toast.error(toErrorMessage(error))
    }
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{budget ? 'Editar presupuesto' : 'Nuevo presupuesto'}</DialogTitle>
          <DialogDescription>
            {periodLabel(period)} · un presupuesto por categoría y mes.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <FormField
            label="Categoría"
            htmlFor="budget-category"
            error={form.formState.errors.categoryId?.message}
          >
            <Controller
              control={form.control}
              name="categoryId"
              render={({ field }) => (
                <CategorySelect
                  id="budget-category"
                  value={field.value}
                  onChange={field.onChange}
                  categories={categories}
                  kind="expense"
                  includeInactive={Boolean(budget)}
                  disabled={Boolean(budget)}
                />
              )}
            />
          </FormField>

          <FormField
            label="Monto presupuestado"
            htmlFor="budget-amount"
            error={form.formState.errors.amount?.message}
            hint="Si ya existe un presupuesto para esa categoría y mes, se actualizará."
          >
            <Controller
              control={form.control}
              name="amount"
              render={({ field }) => (
                <CurrencyField
                  id="budget-amount"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  autoFocus
                />
              )}
            />
          </FormField>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={upsertMutation.isPending || !dataReady}>
              {upsertMutation.isPending && <Loader2 className="size-4 animate-spin" />}
              Guardar presupuesto
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
