import { useEffect, useMemo } from 'react'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/components/ui/toast'
import {
  useDeleteReserveAllocation,
  useUpsertReserveAllocation,
} from '@/hooks/use-reserves'
import {
  currentPayPeriod,
  nextPayPeriod,
  payPeriodKey,
  payPeriodLabel,
  payPeriodPayDate,
} from '@/domain/pay-periods'
import { formatDateShort, makeISODate } from '@/lib/dates'
import { formatCentsForInput, formatCOP, parseAmountOrZero } from '@/lib/money'
import { toErrorMessage } from '@/lib/utils'
import type {
  PayPeriodRef,
  ReserveAllocation,
  ReserveTarget,
} from '@/types/domain'
import {
  reserveAllocationFormSchema,
  type ReserveAllocationFormValues,
} from '../schemas'

function buildPeriods(start: PayPeriodRef): PayPeriodRef[] {
  const periods: PayPeriodRef[] = []
  let cursor = start
  for (let index = 0; index < 12; index += 1) {
    periods.push(cursor)
    cursor = nextPayPeriod(cursor)
  }
  return periods
}

export function ReserveAllocationDialog({
  open,
  onOpenChange,
  target,
  allocations,
  defaultRef,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  target: ReserveTarget | null
  allocations: readonly ReserveAllocation[]
  defaultRef?: PayPeriodRef
}) {
  const toast = useToast()
  const upsertMutation = useUpsertReserveAllocation()
  const deleteMutation = useDeleteReserveAllocation()
  const isPending = upsertMutation.isPending || deleteMutation.isPending

  const periods = useMemo(
    () => buildPeriods(defaultRef ?? currentPayPeriod()),
    [defaultRef],
  )
  const startKey = periods[0] ? payPeriodKey(periods[0]) : ''
  const targetAllocations = target
    ? allocations.filter((allocation) => allocation.targetId === target.id)
    : []
  const reservedCents = targetAllocations.reduce(
    (total, allocation) => total + allocation.amountCents,
    0,
  )

  const form = useForm<ReserveAllocationFormValues>({
    resolver: zodResolver(reserveAllocationFormSchema),
    defaultValues: { periodKey: startKey, amount: '' },
  })

  const selectedKey = form.watch('periodKey')
  const selectedRef = periods.find((period) => payPeriodKey(period) === selectedKey) ?? periods[0]
  const existingForSelected = selectedRef
    ? targetAllocations.find(
        (allocation) =>
          allocation.period === selectedRef.period &&
          allocation.periodMonth === makeISODate(selectedRef.year, selectedRef.month, 1),
      )
    : undefined
  const reservedOtherPeriods = reservedCents - (existingForSelected?.amountCents ?? 0)
  const maxForSelected = target
    ? Math.max(0, target.targetAmountCents - reservedOtherPeriods)
    : 0
  const startRef = periods[0]
  const existingAtStart = startRef
    ? targetAllocations.find(
        (allocation) =>
          allocation.period === startRef.period &&
          allocation.periodMonth === makeISODate(startRef.year, startRef.month, 1),
      )
    : undefined

  useEffect(() => {
    if (!open) return
    form.reset({
      periodKey: startKey,
      amount: existingAtStart ? formatCentsForInput(existingAtStart.amountCents) : '',
    })
  }, [open, target?.id, startKey, existingAtStart?.amountCents])

  const handlePeriodChange = (key: string) => {
    form.setValue('periodKey', key, { shouldValidate: true })
    form.clearErrors('amount')
    const ref = periods.find((period) => payPeriodKey(period) === key)
    const existing = ref
      ? targetAllocations.find(
          (allocation) =>
            allocation.period === ref.period &&
            allocation.periodMonth === makeISODate(ref.year, ref.month, 1),
        )
      : undefined
    form.setValue(
      'amount',
      existing && existing.amountCents > 0 ? formatCentsForInput(existing.amountCents) : '',
    )
  }

  const onSubmit = form.handleSubmit(async (values) => {
    if (!target || !selectedRef) return
    const amountCents = parseAmountOrZero(values.amount) ?? 0
    if (amountCents <= 0) {
      if (existingForSelected) {
        try {
          await deleteMutation.mutateAsync(existingForSelected.id)
          toast.success('Reserva quitada de esta quincena.')
          onOpenChange(false)
        } catch (error) {
          toast.error(toErrorMessage(error))
        }
      } else {
        form.setError('amount', { message: 'Ingresa un monto mayor que cero' })
      }
      return
    }
    if (amountCents > maxForSelected) {
      form.setError('amount', {
        message: `Máximo para esta quincena: ${formatCOP(maxForSelected)}`,
      })
      return
    }
    try {
      await upsertMutation.mutateAsync({
        targetId: target.id,
        periodMonth: makeISODate(selectedRef.year, selectedRef.month, 1),
        period: selectedRef.period,
        amountCents,
      })
      toast.success('Reserva asignada a la quincena.')
      onOpenChange(false)
    } catch (error) {
      toast.error(toErrorMessage(error))
    }
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Asignar reserva · {target?.name ?? ''}</DialogTitle>
          <DialogDescription>
            {target
              ? `Objetivo ${formatCOP(target.targetAmountCents)} · Reservado ${formatCOP(reservedCents)} · Falta ${formatCOP(Math.max(0, target.targetAmountCents - reservedCents))}`
              : ''}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <FormField label="Quincena" htmlFor="reserve-allocation-period" error={form.formState.errors.periodKey?.message}>
            <Controller
              control={form.control}
              name="periodKey"
              render={({ field }) => (
                <Select value={field.value} onValueChange={handlePeriodChange}>
                  <SelectTrigger id="reserve-allocation-period">
                    <SelectValue placeholder="Selecciona una quincena" />
                  </SelectTrigger>
                  <SelectContent className="max-h-72">
                    {periods.map((period) => (
                      <SelectItem key={payPeriodKey(period)} value={payPeriodKey(period)}>
                        {payPeriodLabel(period)} · {formatDateShort(payPeriodPayDate(period))}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </FormField>

          <FormField
            label="Monto a reservar de esta quincena"
            htmlFor="reserve-allocation-amount"
            error={form.formState.errors.amount?.message}
            hint={`Máximo para esta quincena: ${formatCOP(maxForSelected)}. Deja 0 para quitar la reserva.`}
          >
            <Controller
              control={form.control}
              name="amount"
              render={({ field }) => (
                <CurrencyField
                  id="reserve-allocation-amount"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  autoFocus
                />
              )}
            />
          </FormField>

          {reservedOtherPeriods > 0 && (
            <p className="rounded-xl border border-border bg-surface/60 p-3 text-[11px] text-subtle">
              Ya tienes {formatCOP(reservedOtherPeriods)} reservados en otras quincenas para este
              pago.
            </p>
          )}

          <p className="text-[11px] leading-relaxed text-subtle">
            Reservar es apartar dinero en tu plan. No mueve saldos bancarios ni crea gastos.
          </p>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isPending || !target}>
              {isPending && <Loader2 className="size-4 animate-spin" />}
              Guardar reserva
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
