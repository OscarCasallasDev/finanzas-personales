import { useEffect } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm } from 'react-hook-form'
import { Loader2 } from 'lucide-react'
import { DateField, FormField } from '@/components/shared/form-fields'
import { Badge } from '@/components/ui/badge'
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
import {
  useCreateCardRate,
  useCreateCreditCard,
  useUpdateCardRate,
  useUpdateCreditCard,
} from '@/hooks/use-credit-cards'
import { todayISO } from '@/lib/dates'
import { cn, toErrorMessage } from '@/lib/utils'
import type { CardInterestRate, CreditCard } from '@/types/domain'
import { cardFormSchema, rateFormSchema, type CardFormValues, type RateFormValues } from '../schemas'

function buildCardDefaults(card?: CreditCard | null): CardFormValues {
  return {
    name: card?.name ?? '',
    issuer: card?.issuer ?? 'BBVA',
    brand: card?.brand ?? 'Mastercard',
    lastFour: card?.lastFour ?? '',
    statementDay: String(card?.statementDay ?? 30),
    paymentDueDay: card?.paymentDueDay ? String(card.paymentDueDay) : '',
    statementConfirmed: card?.statementConfirmed ?? false,
    paymentDueConfirmed: card?.paymentDueConfirmed ?? false,
  }
}

export function CreditCardDialog({
  open,
  onOpenChange,
  card,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  card?: CreditCard | null
}) {
  const toast = useToast()
  const createMutation = useCreateCreditCard()
  const updateMutation = useUpdateCreditCard()
  const isPending = createMutation.isPending || updateMutation.isPending
  const form = useForm<CardFormValues>({
    resolver: zodResolver(cardFormSchema),
    defaultValues: buildCardDefaults(card),
  })

  useEffect(() => {
    if (!open) return
    form.reset(buildCardDefaults(card))
  }, [open, card, form])

  const onSubmit = form.handleSubmit(async (values) => {
    const payload = {
      name: values.name,
      issuer: values.issuer?.trim() || 'BBVA',
      brand: values.brand?.trim() || 'Mastercard',
      lastFour: values.lastFour?.trim() || null,
      statementDay: Number(values.statementDay),
      paymentDueDay: values.paymentDueDay ? Number(values.paymentDueDay) : null,
      statementConfirmed: values.statementConfirmed,
      paymentDueConfirmed: values.paymentDueConfirmed,
    }
    try {
      if (card) {
        await updateMutation.mutateAsync({ id: card.id, input: payload })
        toast.success('Tarjeta actualizada.')
      } else {
        await createMutation.mutateAsync(payload)
        toast.success('Tarjeta creada.')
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
          <DialogTitle>{card ? 'Configurar tarjeta' : 'Nueva tarjeta'}</DialogTitle>
          <DialogDescription>
            Fechas de corte y pago. Si no las conoces, déjalas sin confirmar y actualízalas con el
            extracto real.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <FormField label="Nombre" htmlFor="card-name" error={form.formState.errors.name?.message}>
            <Controller
              control={form.control}
              name="name"
              render={({ field }) => (
                <Input id="card-name" value={field.value} onChange={field.onChange} />
              )}
            />
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Emisor" htmlFor="card-issuer">
              <Controller
                control={form.control}
                name="issuer"
                render={({ field }) => (
                  <Input id="card-issuer" value={field.value ?? ''} onChange={field.onChange} />
                )}
              />
            </FormField>
            <FormField label="Marca" htmlFor="card-brand">
              <Controller
                control={form.control}
                name="brand"
                render={({ field }) => (
                  <Input id="card-brand" value={field.value ?? ''} onChange={field.onChange} />
                )}
              />
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Últimos 4" htmlFor="card-last-four" error={form.formState.errors.lastFour?.message}>
              <Controller
                control={form.control}
                name="lastFour"
                render={({ field }) => (
                  <Input
                    id="card-last-four"
                    value={field.value ?? ''}
                    onChange={field.onChange}
                    inputMode="numeric"
                    maxLength={4}
                    placeholder="Opcional"
                  />
                )}
              />
            </FormField>
            <FormField label="Día de corte" htmlFor="card-statement-day" error={form.formState.errors.statementDay?.message}>
              <Controller
                control={form.control}
                name="statementDay"
                render={({ field }) => (
                  <Input
                    id="card-statement-day"
                    value={field.value}
                    onChange={field.onChange}
                    inputMode="numeric"
                  />
                )}
              />
            </FormField>
            <FormField
              label="Día límite de pago"
              htmlFor="card-payment-day"
              error={form.formState.errors.paymentDueDay?.message}
              hint="Pendiente si lo dejas vacío"
            >
              <Controller
                control={form.control}
                name="paymentDueDay"
                render={({ field }) => (
                  <Input
                    id="card-payment-day"
                    value={field.value ?? ''}
                    onChange={field.onChange}
                    inputMode="numeric"
                    placeholder="Pendiente"
                  />
                )}
              />
            </FormField>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <Controller
              control={form.control}
              name="statementConfirmed"
              render={({ field }) => (
                <button
                  type="button"
                  onClick={() => field.onChange(!field.value)}
                  aria-pressed={field.value}
                  className={cn(
                    'rounded-xl border px-3 py-2 text-left text-xs',
                    field.value
                      ? 'border-primary/30 bg-primary/[0.06]'
                      : 'border-warning/30 bg-warning/[0.05]',
                  )}
                >
                  <span className="block font-medium">Fecha de corte</span>
                  <span className={field.value ? 'text-primary' : 'text-warning'}>
                    {field.value ? 'Confirmada' : 'Pendiente de confirmar'}
                  </span>
                </button>
              )}
            />
            <Controller
              control={form.control}
              name="paymentDueConfirmed"
              render={({ field }) => (
                <button
                  type="button"
                  onClick={() => field.onChange(!field.value)}
                  aria-pressed={field.value}
                  className={cn(
                    'rounded-xl border px-3 py-2 text-left text-xs',
                    field.value
                      ? 'border-primary/30 bg-primary/[0.06]'
                      : 'border-warning/30 bg-warning/[0.05]',
                  )}
                >
                  <span className="block font-medium">Fecha límite de pago</span>
                  <span className={field.value ? 'text-primary' : 'text-warning'}>
                    {field.value ? 'Confirmada' : 'Pendiente de confirmar'}
                  </span>
                </button>
              )}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2 className="size-4 animate-spin" />}
              Guardar tarjeta
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function buildRateDefaults(rate?: CardInterestRate | null): RateFormValues {
  return {
    monthlyRate:
      rate?.monthlyRate !== undefined ? String(rate.monthlyRate).replace('.', ',') : '2,10',
    annualEffectiveRate:
      rate?.annualEffectiveRate !== null && rate?.annualEffectiveRate !== undefined
        ? String(rate.annualEffectiveRate).replace('.', ',')
        : '28,31',
    effectiveFrom: rate?.effectiveFrom ?? todayISO(),
    source: rate?.source ?? '',
    isConfirmed: rate?.isConfirmed ?? false,
  }
}

export function CardRateDialog({
  open,
  onOpenChange,
  cardId,
  rate,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  cardId: string
  rate?: CardInterestRate | null
}) {
  const toast = useToast()
  const createMutation = useCreateCardRate()
  const updateMutation = useUpdateCardRate()
  const form = useForm<RateFormValues>({
    resolver: zodResolver(rateFormSchema),
    defaultValues: buildRateDefaults(rate),
  })

  useEffect(() => {
    if (!open) return
    form.reset(buildRateDefaults(rate))
  }, [open, rate, form])

  const onSubmit = form.handleSubmit(async (values) => {
    const monthly = Number(values.monthlyRate.replace(',', '.'))
    const annual = values.annualEffectiveRate
      ? Number(values.annualEffectiveRate.replace(',', '.'))
      : null
    const payload = {
      cardId,
      monthlyRate: monthly,
      annualEffectiveRate: annual,
      effectiveFrom: values.effectiveFrom,
      source: values.source?.trim() || null,
      isConfirmed: values.isConfirmed,
    }
    try {
      if (rate) {
        await updateMutation.mutateAsync({ id: rate.id, input: payload })
        toast.success('Tasa actualizada.')
      } else {
        await createMutation.mutateAsync(payload)
        toast.success('Tasa registrada.')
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
          <DialogTitle>{rate ? 'Editar tasa' : 'Registrar tasa'}</DialogTitle>
          <DialogDescription>
            La tasa es configurable y no se codifica en los componentes. Marca si está confirmada
            por el tarifario o el extracto.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Tasa mensual (%)" htmlFor="rate-monthly" error={form.formState.errors.monthlyRate?.message}>
              <Controller
                control={form.control}
                name="monthlyRate"
                render={({ field }) => (
                  <Input
                    id="rate-monthly"
                    value={field.value}
                    onChange={field.onChange}
                    inputMode="decimal"
                  />
                )}
              />
            </FormField>
            <FormField label="Tasa efectiva anual (%)" htmlFor="rate-annual" error={form.formState.errors.annualEffectiveRate?.message}>
              <Controller
                control={form.control}
                name="annualEffectiveRate"
                render={({ field }) => (
                  <Input
                    id="rate-annual"
                    value={field.value ?? ''}
                    onChange={field.onChange}
                    inputMode="decimal"
                  />
                )}
              />
            </FormField>
          </div>

          <FormField label="Vigente desde" htmlFor="rate-date" error={form.formState.errors.effectiveFrom?.message}>
            <Controller
              control={form.control}
              name="effectiveFrom"
              render={({ field }) => (
                <DateField id="rate-date" value={field.value} onChange={field.onChange} />
              )}
            />
          </FormField>

          <FormField label="Fuente" htmlFor="rate-source" hint="Ej. tarifario BBVA de noviembre 2026">
            <Controller
              control={form.control}
              name="source"
              render={({ field }) => (
                <Input
                  id="rate-source"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  placeholder="Tarifario o extracto consultado"
                />
              )}
            />
          </FormField>

          <Controller
            control={form.control}
            name="isConfirmed"
            render={({ field }) => (
              <button
                type="button"
                onClick={() => field.onChange(!field.value)}
                aria-pressed={field.value}
                className={cn(
                  'flex w-full items-center justify-between rounded-xl border px-3 py-2 text-sm',
                  field.value
                    ? 'border-primary/30 bg-primary/[0.06]'
                    : 'border-warning/30 bg-warning/[0.05]',
                )}
              >
                <span>Tasa confirmada con el banco</span>
                <Badge variant={field.value ? 'income' : 'warning'}>
                  {field.value ? 'Confirmada' : 'Estimada'}
                </Badge>
              </button>
            )}
          />

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending}>
              {(createMutation.isPending || updateMutation.isPending) && (
                <Loader2 className="size-4 animate-spin" />
              )}
              Guardar tasa
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
