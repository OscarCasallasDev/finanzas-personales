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
import { Input, Textarea } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/components/ui/toast'
import { useCreditCards } from '@/hooks/use-credit-cards'
import {
  useCreateReserveTarget,
  useUpdateReserveTarget,
} from '@/hooks/use-reserves'
import { formatCentsForInput, parseAmountInput } from '@/lib/money'
import { toErrorMessage } from '@/lib/utils'
import type { ReserveTarget } from '@/types/domain'
import type { ReserveKind } from '@/types/database'
import { reserveTargetFormSchema, type ReserveTargetFormValues } from '../schemas'

function buildDefaults(
  target?: ReserveTarget | null,
  cardId?: string,
): ReserveTargetFormValues {
  return {
    name: target?.name ?? '',
    targetAmount: target ? formatCentsForInput(target.targetAmountCents) : '',
    dueDate: target?.dueDate ?? '',
    kind: target?.kind ?? 'other',
    cardId: target?.linkedId ?? cardId ?? '',
    notes: target?.notes ?? '',
  }
}

export function ReserveTargetDialog({
  open,
  onOpenChange,
  target,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  target?: ReserveTarget | null
}) {
  const toast = useToast()
  const { data: cards = [] } = useCreditCards()
  const createMutation = useCreateReserveTarget()
  const updateMutation = useUpdateReserveTarget()
  const isPending = createMutation.isPending || updateMutation.isPending

  const form = useForm<ReserveTargetFormValues>({
    resolver: zodResolver(reserveTargetFormSchema),
    defaultValues: buildDefaults(target, cards[0]?.id),
  })

  useEffect(() => {
    if (!open) return
    form.reset(buildDefaults(target, cards[0]?.id))
  }, [open, target, cards.length])

  const kind = form.watch('kind')

  const onSubmit = form.handleSubmit(async (values) => {
    const targetAmountCents = parseAmountInput(values.targetAmount)
    if (!targetAmountCents) return
    const payload = {
      name: values.name,
      targetAmountCents,
      dueDate: values.dueDate,
      kind: values.kind as ReserveKind,
      linkedId: values.kind === 'card' ? (values.cardId ?? null) : null,
      notes: values.notes ?? null,
    }
    try {
      if (target) {
        await updateMutation.mutateAsync({ id: target.id, input: payload })
        toast.success('Reserva actualizada.')
      } else {
        await createMutation.mutateAsync(payload)
        toast.success('Reserva creada.')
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
          <DialogTitle>{target ? 'Editar reserva' : 'Nueva reserva'}</DialogTitle>
          <DialogDescription>
            Para un pago futuro que quieres separar desde varias quincenas.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <FormField label="Nombre" htmlFor="reserve-name" error={form.formState.errors.name?.message}>
            <Controller
              control={form.control}
              name="name"
              render={({ field }) => (
                <Input
                  id="reserve-name"
                  value={field.value}
                  onChange={field.onChange}
                  placeholder="Pago tarjeta BBVA de enero"
                />
              )}
            />
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Valor a reservar" htmlFor="reserve-amount" error={form.formState.errors.targetAmount?.message}>
              <Controller
                control={form.control}
                name="targetAmount"
                render={({ field }) => (
                  <CurrencyField
                    id="reserve-amount"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                  />
                )}
              />
            </FormField>
            <FormField label="Fecha límite (opcional)" htmlFor="reserve-due" error={form.formState.errors.dueDate?.message}>
              <Controller
                control={form.control}
                name="dueDate"
                render={({ field }) => (
                  <DateField id="reserve-due" value={field.value ?? ''} onChange={field.onChange} />
                )}
              />
            </FormField>
          </div>

          <FormField label="¿Para qué es?" htmlFor="reserve-kind" error={form.formState.errors.kind?.message}>
            <Controller
              control={form.control}
              name="kind"
              render={({ field }) => (
                <Select
                  value={field.value}
                  onValueChange={(value) => field.onChange(value as ReserveKind)}
                >
                  <SelectTrigger id="reserve-kind">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="card">Tarjeta de crédito</SelectItem>
                    <SelectItem value="debt">Deuda personal</SelectItem>
                    <SelectItem value="other">Otro pago futuro</SelectItem>
                  </SelectContent>
                </Select>
              )}
            />
          </FormField>

          {kind === 'card' && (
            <FormField label="Tarjeta" htmlFor="reserve-card" error={form.formState.errors.cardId?.message}>
              <Controller
                control={form.control}
                name="cardId"
                render={({ field }) => (
                  <Select value={field.value ?? undefined} onValueChange={field.onChange}>
                    <SelectTrigger id="reserve-card">
                      <SelectValue placeholder="Selecciona la tarjeta" />
                    </SelectTrigger>
                    <SelectContent>
                      {cards.map((card) => (
                        <SelectItem key={card.id} value={card.id}>
                          {card.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>
          )}

          <FormField label="Nota (opcional)" htmlFor="reserve-notes">
            <Controller
              control={form.control}
              name="notes"
              render={({ field }) => (
                <Textarea
                  id="reserve-notes"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  maxLength={300}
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
              Guardar reserva
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
