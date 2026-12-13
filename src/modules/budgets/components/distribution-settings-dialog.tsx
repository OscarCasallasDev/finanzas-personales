import { useEffect } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm } from 'react-hook-form'
import { Loader2 } from 'lucide-react'
import { FormField } from '@/components/shared/form-fields'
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
import { useToast } from '@/components/ui/toast'
import { useBudgetSettings, useUpdateBudgetSettings } from '@/hooks/use-budgets'
import { toErrorMessage } from '@/lib/utils'
import type { BudgetSettings } from '@/types/domain'
import { distributionSchema, type DistributionFormValues } from '../schemas'

function buildDefaults(settings: BudgetSettings): DistributionFormValues {
  return {
    needs: String(settings.needsPct),
    wants: String(settings.wantsPct),
    savings: String(settings.savingsPct),
  }
}

export function DistributionSettingsDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const toast = useToast()
  const settingsQuery = useBudgetSettings()
  const updateMutation = useUpdateBudgetSettings()
  const settings = settingsQuery.data ?? { needsPct: 50, wantsPct: 30, savingsPct: 20 }

  const form = useForm<DistributionFormValues>({
    resolver: zodResolver(distributionSchema),
    defaultValues: buildDefaults(settings),
  })

  useEffect(() => {
    if (!open) return
    form.reset(buildDefaults(settings))
  }, [open, settingsQuery.dataUpdatedAt, form])

  const needs = Number(form.watch('needs').replace(',', '.')) || 0
  const wants = Number(form.watch('wants').replace(',', '.')) || 0
  const savings = Number(form.watch('savings').replace(',', '.')) || 0
  const total = needs + wants + savings

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await updateMutation.mutateAsync({
        needsPct: Number(values.needs.replace(',', '.')),
        wantsPct: Number(values.wants.replace(',', '.')),
        savingsPct: Number(values.savings.replace(',', '.')),
      })
      toast.success('Distribución de referencia actualizada.')
      onOpenChange(false)
    } catch (error) {
      toast.error(toErrorMessage(error))
    }
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Ajustar distribución de referencia</DialogTitle>
          <DialogDescription>
            La regla 50/30/20 es una guía, no una obligación. Define tus propios porcentajes;
            deben sumar 100%.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <FormField
              label="Necesidades"
              htmlFor="pct-needs"
              error={form.formState.errors.needs?.message}
            >
              <Controller
                control={form.control}
                name="needs"
                render={({ field }) => (
                  <Input
                    id="pct-needs"
                    value={field.value}
                    onChange={field.onChange}
                    inputMode="decimal"
                    className="text-center"
                  />
                )}
              />
            </FormField>
            <FormField
              label="Deseos"
              htmlFor="pct-wants"
              error={form.formState.errors.wants?.message}
            >
              <Controller
                control={form.control}
                name="wants"
                render={({ field }) => (
                  <Input
                    id="pct-wants"
                    value={field.value}
                    onChange={field.onChange}
                    inputMode="decimal"
                    className="text-center"
                  />
                )}
              />
            </FormField>
            <FormField
              label="Ahorro"
              htmlFor="pct-savings"
              error={form.formState.errors.savings?.message}
            >
              <Controller
                control={form.control}
                name="savings"
                render={({ field }) => (
                  <Input
                    id="pct-savings"
                    value={field.value}
                    onChange={field.onChange}
                    inputMode="decimal"
                    className="text-center"
                  />
                )}
              />
            </FormField>
          </div>

          <p
            className={
              Math.abs(total - 100) < 0.001
                ? 'text-xs text-income'
                : 'text-xs text-expense'
            }
          >
            Total: {total.toLocaleString('es-CO', { maximumFractionDigits: 2 })}% de 100%
          </p>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={updateMutation.isPending}>
              {updateMutation.isPending && <Loader2 className="size-4 animate-spin" />}
              Guardar porcentajes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
