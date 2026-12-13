import { useEffect } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm } from 'react-hook-form'
import { Info, Loader2 } from 'lucide-react'
import { AccountSelect } from '@/components/shared/entity-selects'
import { CurrencyField, DateField, FormField } from '@/components/shared/form-fields'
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
import {
  useCreateCardPurchase,
  useRegisterCardPayment,
  useUpdateCardPurchase,
  useUpsertCardActual,
} from '@/hooks/use-credit-cards'
import { todayISO } from '@/lib/dates'
import { formatCentsForInput, formatCOP, parseAmountInput, parseAmountOrZero } from '@/lib/money'
import { toErrorMessage } from '@/lib/utils'
import type {
  CardInstallmentActual,
  CardInterestRate,
  CardPurchase,
  CardScheduleRow,
  CreditCard,
} from '@/types/domain'
import { buildAmortizationSchedule } from '@/domain/credit-card'
import {
  cardActualFormSchema,
  cardPaymentFormSchema,
  purchaseFormSchema,
  type CardActualFormValues,
  type CardPaymentFormValues,
  type PurchaseFormValues,
} from '../schemas'

function buildPurchaseDefaults(purchase?: CardPurchase | null, rateId?: string): PurchaseFormValues {
  return {
    name: purchase?.name ?? '',
    capital: purchase ? formatCentsForInput(purchase.capitalCents) : '',
    installments: purchase ? String(purchase.installments) : '6',
    purchaseDate: purchase?.purchaseDate ?? '',
    firstStatementDate: purchase?.firstStatementDate ?? '',
    bankInstallmentAmount:
      purchase?.bankInstallmentAmountCents != null
        ? formatCentsForInput(purchase.bankInstallmentAmountCents)
        : '',
    interestRateId: purchase?.interestRateId ?? rateId ?? '',
    notes: purchase?.notes ?? '',
  }
}

export function PurchaseDialog({
  open,
  onOpenChange,
  cardId,
  purchase,
  rates,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  cardId: string
  purchase?: CardPurchase | null
  rates: CardInterestRate[]
}) {
  const toast = useToast()
  const createMutation = useCreateCardPurchase()
  const updateMutation = useUpdateCardPurchase()
  const form = useForm<PurchaseFormValues>({
    resolver: zodResolver(purchaseFormSchema),
    defaultValues: buildPurchaseDefaults(purchase, rates[0]?.id),
  })
  const isPending = createMutation.isPending || updateMutation.isPending

  useEffect(() => {
    if (!open) return
    form.reset(buildPurchaseDefaults(purchase, rates[0]?.id))
  }, [open, purchase, rates, form])

  const capitalCents = parseAmountInput(form.watch('capital') ?? '') ?? 0
  const installments = Number(form.watch('installments')) || 1
  const rateId = form.watch('interestRateId')
  const rate = rates.find((item) => item.id === rateId) ?? null
  const preview =
    capitalCents > 0
      ? buildAmortizationSchedule(capitalCents, installments, rate?.monthlyRate ?? 0)
      : []
  const previewPayment = preview[0]?.paymentCents ?? 0
  const previewInterest = preview.reduce((total, row) => total + row.interestCents, 0)

  const onSubmit = form.handleSubmit(async (values) => {
    const capital = parseAmountInput(values.capital)
    if (!capital) return
    const bankInstallment =
      values.bankInstallmentAmount && values.bankInstallmentAmount.trim()
        ? parseAmountOrZero(values.bankInstallmentAmount)
        : null
    if (bankInstallment === null) {
      form.setError('bankInstallmentAmount', { message: 'Monto inválido' })
      return
    }
    const input = {
      cardId,
      name: values.name,
      capitalCents: capital,
      installments: Number(values.installments),
      purchaseDate: values.purchaseDate ? values.purchaseDate : null,
      firstStatementDate: values.firstStatementDate ? values.firstStatementDate : null,
      bankInstallmentAmountCents: bankInstallment > 0 ? bankInstallment : null,
      interestRateId: values.interestRateId ? values.interestRateId : null,
      notes: values.notes ?? null,
    }
    try {
      if (purchase) {
        await updateMutation.mutateAsync({ id: purchase.id, input })
        toast.success('Compra actualizada.')
      } else {
        await createMutation.mutateAsync(input)
        toast.success('Compra registrada. No se cuenta como gasto hasta pagar la tarjeta.')
      }
      onOpenChange(false)
    } catch (error) {
      toast.error(toErrorMessage(error))
    }
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{purchase ? 'Editar compra' : 'Nueva compra de tarjeta'}</DialogTitle>
          <DialogDescription>
            La compra es una deuda, no un gasto de efectivo. El pago de la tarjeta es el que
            registra la salida real de dinero.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <FormField label="Nombre" htmlFor="purchase-name" error={form.formState.errors.name?.message}>
            <Controller
              control={form.control}
              name="name"
              render={({ field }) => (
                <Input id="purchase-name" value={field.value} onChange={field.onChange} />
              )}
            />
          </FormField>

          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Capital" htmlFor="purchase-capital" error={form.formState.errors.capital?.message}>
              <Controller
                control={form.control}
                name="capital"
                render={({ field }) => (
                  <CurrencyField
                    id="purchase-capital"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                  />
                )}
              />
            </FormField>
            <FormField label="Cuotas" htmlFor="purchase-installments" error={form.formState.errors.installments?.message}>
              <Controller
                control={form.control}
                name="installments"
                render={({ field }) => (
                  <Input
                    id="purchase-installments"
                    value={field.value}
                    onChange={field.onChange}
                    inputMode="numeric"
                  />
                )}
              />
            </FormField>
            <FormField label="Cuota informada por el banco" htmlFor="purchase-bank-installment" error={form.formState.errors.bankInstallmentAmount?.message} hint="Opcional">
              <Controller
                control={form.control}
                name="bankInstallmentAmount"
                render={({ field }) => (
                  <CurrencyField
                    id="purchase-bank-installment"
                    value={field.value ?? ''}
                    onChange={field.onChange}
                  />
                )}
              />
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Fecha de compra" htmlFor="purchase-date" hint="Pendiente si no la conoces">
              <Controller
                control={form.control}
                name="purchaseDate"
                render={({ field }) => (
                  <DateField id="purchase-date" value={field.value ?? ''} onChange={field.onChange} />
                )}
              />
            </FormField>
            <FormField label="Primer extracto" htmlFor="purchase-first-statement" hint="Pendiente de confirmar">
              <Controller
                control={form.control}
                name="firstStatementDate"
                render={({ field }) => (
                  <DateField
                    id="purchase-first-statement"
                    value={field.value ?? ''}
                    onChange={field.onChange}
                  />
                )}
              />
            </FormField>
          </div>

          <FormField label="Tasa aplicable" htmlFor="purchase-rate" error={form.formState.errors.interestRateId?.message}>
            <Controller
              control={form.control}
              name="interestRateId"
              render={({ field }) => (
                <Select
                  value={field.value || 'none'}
                  onValueChange={(value) => field.onChange(value === 'none' ? '' : value)}
                >
                  <SelectTrigger id="purchase-rate">
                    <SelectValue placeholder="Selecciona una tasa" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sin tasa (proyección sin interés)</SelectItem>
                    {rates.map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.monthlyRate}% mensual · desde {item.effectiveFrom}
                        {item.isConfirmed ? ' · confirmada' : ' · estimada'}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </FormField>

          <div className="rounded-xl border border-border bg-surface/60 p-3 text-xs">
            <p className="flex items-center gap-1.5 font-medium">
              <Info className="size-3.5 text-primary" />
              Proyección matemática
            </p>
            <div className="mt-1.5 grid gap-2 sm:grid-cols-3">
              <span>
                Cuota estimada: <strong>{formatCOP(previewPayment)}</strong>
              </span>
              <span>
                Intereses: <strong>{formatCOP(previewInterest)}</strong>
              </span>
              <span>
                Total: <strong>{formatCOP(capitalCents + previewInterest)}</strong>
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-subtle">
              Es una amortización francesa estimada. La cuota real facturada por el banco
              prevalece y se puede registrar por cuota.
            </p>
          </div>

          <FormField label="Notas (opcional)" htmlFor="purchase-notes">
            <Controller
              control={form.control}
              name="notes"
              render={({ field }) => (
                <Textarea
                  id="purchase-notes"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  maxLength={500}
                />
              )}
            />
          </FormField>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isPending || !capitalCents}>
              {isPending && <Loader2 className="size-4 animate-spin" />}
              Guardar compra
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function CardPaymentDialog({
  open,
  onOpenChange,
  card,
  outstandingCents,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  card: CreditCard | null
  outstandingCents: number
}) {
  const toast = useToast()
  const { data: accounts = [] } = useAccounts()
  const mutation = useRegisterCardPayment()
  const form = useForm<CardPaymentFormValues>({
    resolver: zodResolver(cardPaymentFormSchema),
    defaultValues: {
      amount: '',
      interest: '',
      date: todayISO(),
      accountId: '',
      note: '',
    },
  })

  useEffect(() => {
    if (!open) return
    form.reset({
      amount: '',
      interest: '',
      date: todayISO(),
      accountId: accounts.find((account) => account.isActive)?.id ?? '',
      note: '',
    })
  }, [open])

  const amount = parseAmountInput(form.watch('amount') ?? '') ?? 0
  const interest = parseAmountOrZero(form.watch('interest') ?? '') ?? 0
  const principal = Math.max(0, amount - interest)
  const exceeds = principal > outstandingCents + 0.005

  const onSubmit = form.handleSubmit(async (values) => {
    if (!card) return
    const amountCents = parseAmountInput(values.amount)
    if (!amountCents) return
    const interestCents = parseAmountOrZero(values.interest ?? '') ?? 0
    const principalCents = amountCents - interestCents
    if (principalCents < 0) {
      form.setError('interest', { message: 'El interés no puede superar el pago.' })
      return
    }
    if (principalCents > outstandingCents + 0.005) {
      form.setError('amount', {
        message: `El abono a capital supera el saldo pendiente (${formatCOP(outstandingCents)}).`,
      })
      return
    }
    try {
      await mutation.mutateAsync({
        cardId: card.id,
        amountCents,
        interestCents,
        date: values.date,
        accountId: values.accountId,
        note: values.note ?? null,
      })
      toast.success('Pago de tarjeta registrado como gasto real.')
      onOpenChange(false)
    } catch (error) {
      toast.error(toErrorMessage(error))
    }
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Pagar tarjeta · {card?.name ?? ''}</DialogTitle>
          <DialogDescription>
            Capital pendiente: {formatCOP(outstandingCents)}. El pago completo se registra como
            gasto; solo la parte de capital reduce la deuda de la tarjeta.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Valor pagado" htmlFor="card-payment-amount" error={form.formState.errors.amount?.message}>
              <Controller
                control={form.control}
                name="amount"
                render={({ field }) => (
                  <CurrencyField
                    id="card-payment-amount"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                  />
                )}
              />
            </FormField>
            <FormField label="Interés incluido" htmlFor="card-payment-interest" error={form.formState.errors.interest?.message} hint="Opcional; 0 si no lo conoces">
              <Controller
                control={form.control}
                name="interest"
                render={({ field }) => (
                  <CurrencyField
                    id="card-payment-interest"
                    value={field.value ?? ''}
                    onChange={field.onChange}
                  />
                )}
              />
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Fecha" htmlFor="card-payment-date" error={form.formState.errors.date?.message}>
              <Controller
                control={form.control}
                name="date"
                render={({ field }) => (
                  <DateField id="card-payment-date" value={field.value} onChange={field.onChange} />
                )}
              />
            </FormField>
            <FormField label="Cuenta de pago" htmlFor="card-payment-account" error={form.formState.errors.accountId?.message}>
              <Controller
                control={form.control}
                name="accountId"
                render={({ field }) => (
                  <AccountSelect
                    id="card-payment-account"
                    value={field.value}
                    onChange={field.onChange}
                    accounts={accounts}
                  />
                )}
              />
            </FormField>
          </div>

          <div className="rounded-xl border border-border bg-surface/60 p-3 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-muted">Abono a capital</span>
              <span className="tabular font-medium">{formatCOP(principal)}</span>
            </div>
            <div className="mt-1 flex justify-between gap-2">
              <span className="text-muted">Interés del pago</span>
              <span className="tabular font-medium">{formatCOP(interest)}</span>
            </div>
          </div>

          {exceeds && (
            <p className="rounded-xl border border-warning/30 bg-warning/[0.06] p-2.5 text-[11px] text-warning">
              El abono a capital supera el saldo pendiente. Ajusta el valor o el interés incluido.
            </p>
          )}

          <FormField label="Nota (opcional)" htmlFor="card-payment-note">
            <Controller
              control={form.control}
              name="note"
              render={({ field }) => (
                <Textarea
                  id="card-payment-note"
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
            <Button type="submit" disabled={mutation.isPending || !card || exceeds}>
              {mutation.isPending && <Loader2 className="size-4 animate-spin" />}
              Registrar pago
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function PurchaseActualsDialog({
  open,
  onOpenChange,
  purchase,
  rows,
  actuals,
  onEdit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  purchase: CardPurchase | null
  rows: CardScheduleRow[]
  actuals: CardInstallmentActual[]
  onEdit: (row: CardScheduleRow, actual: CardInstallmentActual | null) => void
}) {
  const purchaseRows = purchase
    ? rows
        .filter((row) => row.purchaseId === purchase.id)
        .sort((a, b) => a.installmentNumber - b.installmentNumber)
    : []
  const actualMap = new Map(
    actuals
      .filter((actual) => actual.purchaseId === purchase?.id)
      .map((actual) => [actual.installmentNumber, actual]),
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Cuotas reales · {purchase?.name ?? ''}</DialogTitle>
          <DialogDescription>
            Registra lo que el banco facturó. Si difiere de la proyección, prevalece el valor real.
          </DialogDescription>
        </DialogHeader>

        <div className="divide-y divide-border/70">
          {purchaseRows.map((row) => {
            const actual = actualMap.get(row.installmentNumber) ?? null
            return (
              <div key={row.installmentNumber} className="flex items-center gap-3 py-2.5">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-elevated text-xs font-medium">
                  {row.installmentNumber}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">
                    {actual ? formatCOP(actual.totalCents) : formatCOP(row.projectedPaymentCents)}
                    {actual && <Badge variant="income" className="ml-2">Real</Badge>}
                  </p>
                  <p className="text-[11px] text-subtle">
                    {row.dueDate ? `Vence ${row.dueDate}` : 'Fecha por confirmar'}
                    {actual?.paidDate ? ` · pagada ${actual.paidDate}` : ''}
                  </p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => onEdit(row, actual)}>
                  {actual ? 'Editar real' : 'Registrar real'}
                </Button>
              </div>
            )
          })}
        </div>
      </DialogContent>
    </Dialog>
  )
}

export function CardActualDialog({
  open,
  onOpenChange,
  row,
  actual,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  row: CardScheduleRow | null
  actual: CardInstallmentActual | null
}) {
  const toast = useToast()
  const mutation = useUpsertCardActual()
  const form = useForm<CardActualFormValues>({
    resolver: zodResolver(cardActualFormSchema),
    defaultValues: {
      statementDate: '',
      dueDate: '',
      principal: '',
      interest: '',
      paidDate: '',
      note: '',
    },
  })

  useEffect(() => {
    if (!open || !row) return
    form.reset({
      statementDate: row.statementDate ?? '',
      dueDate: row.dueDate ?? '',
      principal: formatCentsForInput(actual?.principalCents ?? row.projectedPrincipalCents),
      interest: formatCentsForInput(actual?.interestCents ?? row.projectedInterestCents),
      paidDate: actual?.paidDate ?? '',
      note: actual?.note ?? '',
    })
  }, [open, row, actual, form])

  const principal = parseAmountOrZero(form.watch('principal') ?? '') ?? 0
  const interest = parseAmountOrZero(form.watch('interest') ?? '') ?? 0
  const total = principal + interest

  const onSubmit = form.handleSubmit(async (values) => {
    if (!row) return
    if (total <= 0) {
      form.setError('principal', { message: 'El total de la cuota debe ser mayor que cero' })
      return
    }
    try {
      await mutation.mutateAsync({
        purchaseId: row.purchaseId,
        installmentNumber: row.installmentNumber,
        statementDate: values.statementDate ? values.statementDate : null,
        dueDate: values.dueDate ? values.dueDate : null,
        principalCents: principal,
        interestCents: interest,
        totalCents: total,
        paidDate: values.paidDate ? values.paidDate : null,
        note: values.note ?? null,
      })
      toast.success('Cuota real guardada.')
      onOpenChange(false)
    } catch (error) {
      toast.error(toErrorMessage(error))
    }
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            Cuota {row?.installmentNumber} · {row?.purchaseName}
          </DialogTitle>
          <DialogDescription>
            Proyección: {row ? formatCOP(row.projectedPaymentCents) : '—'}. Registra el valor
            real del extracto; no crea un movimiento financiero ni paga la tarjeta por sí solo.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Capital real" htmlFor="actual-principal" error={form.formState.errors.principal?.message}>
              <Controller
                control={form.control}
                name="principal"
                render={({ field }) => (
                  <CurrencyField
                    id="actual-principal"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                  />
                )}
              />
            </FormField>
            <FormField label="Interés real" htmlFor="actual-interest" error={form.formState.errors.interest?.message}>
              <Controller
                control={form.control}
                name="interest"
                render={({ field }) => (
                  <CurrencyField
                    id="actual-interest"
                    value={field.value ?? ''}
                    onChange={field.onChange}
                  />
                )}
              />
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Extracto" htmlFor="actual-statement">
              <Controller
                control={form.control}
                name="statementDate"
                render={({ field }) => (
                  <DateField id="actual-statement" value={field.value ?? ''} onChange={field.onChange} />
                )}
              />
            </FormField>
            <FormField label="Vence" htmlFor="actual-due">
              <Controller
                control={form.control}
                name="dueDate"
                render={({ field }) => (
                  <DateField id="actual-due" value={field.value ?? ''} onChange={field.onChange} />
                )}
              />
            </FormField>
            <FormField label="Pagada el" htmlFor="actual-paid">
              <Controller
                control={form.control}
                name="paidDate"
                render={({ field }) => (
                  <DateField id="actual-paid" value={field.value ?? ''} onChange={field.onChange} />
                )}
              />
            </FormField>
          </div>

          <div className="rounded-xl border border-border bg-surface/60 p-3 text-sm">
            <div className="flex justify-between">
              <span className="text-muted">Total real de la cuota</span>
              <span className="tabular font-semibold">{formatCOP(total)}</span>
            </div>
          </div>

          <FormField label="Nota (opcional)" htmlFor="actual-note">
            <Controller
              control={form.control}
              name="note"
              render={({ field }) => (
                <Textarea
                  id="actual-note"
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
            <Button type="submit" disabled={mutation.isPending || !row}>
              {mutation.isPending && <Loader2 className="size-4 animate-spin" />}
              Guardar cuota real
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
