import { useEffect, useRef, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import { ArrowLeftRight, Loader2, PlusCircle, Wallet } from 'lucide-react'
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useToast } from '@/components/ui/toast'
import { useAccounts } from '@/hooks/use-accounts'
import { useCategories } from '@/hooks/use-categories'
import { usePhase3Ready } from '@/hooks/use-reserves'
import {
  useCreateTransaction,
  useCreateTransfer,
  useRegisterLoanIncome,
} from '@/hooks/use-transactions'
import { todayISO } from '@/lib/dates'
import {
  findOtherIncomeCategory,
  findSalaryCategory,
} from '@/lib/categories'
import { MONTH_LABELS } from '@/lib/dates'
import { parseAmountInput } from '@/lib/money'
import { cn, toErrorMessage } from '@/lib/utils'
import type { Account, Category } from '@/types/domain'
import {
  quickExpenseSchema,
  quickIncomeSchema,
  transferFormSchema,
  type QuickExpenseFormValues,
  type QuickIncomeFormValues,
  type TransferFormValues,
} from '../schemas'

export type QuickTab = 'expense' | 'income' | 'transfer'

function monthName(dateISO: string): string {
  return MONTH_LABELS[Number(dateISO.slice(5, 7)) - 1].toLowerCase()
}

function suggestedIncomeName(dateISO: string): string {
  const day = Number(dateISO.slice(8, 10))
  if (day === 15) return `Quincena del 15 de ${monthName(dateISO)}`
  const lastDay = new Date(
    Date.UTC(Number(dateISO.slice(0, 4)), Number(dateISO.slice(5, 7)), 0),
  ).getUTCDate()
  if (day === lastDay) return `Fin de mes de ${monthName(dateISO)}`
  return 'Salario'
}

function expenseDefaults(categories: readonly Category[], accounts: readonly Account[]): QuickExpenseFormValues {
  return {
    name: '',
    amount: '',
    date: todayISO(),
    categoryId: categories.find((category) => category.kind === 'expense' && category.isActive)?.id ?? '',
    accountId: accounts.find((account) => account.isActive)?.id ?? '',
  }
}

function incomeDefaults(accounts: readonly Account[]): QuickIncomeFormValues {
  const date = todayISO()
  return {
    name: suggestedIncomeName(date),
    amount: '',
    date,
    accountId: accounts.find((account) => account.isActive)?.id ?? '',
    incomeKind: 'salary',
    origin: '',
    isLoan: false,
  }
}

function transferDefaults(accounts: readonly Account[]): TransferFormValues {
  const active = accounts.filter((account) => account.isActive)
  return {
    fromAccountId: active[0]?.id ?? '',
    toAccountId: active[1]?.id ?? '',
    amount: '',
    date: todayISO(),
    name: '',
    description: '',
  }
}

export function QuickAddDialog({
  open,
  onOpenChange,
  initialTab = 'expense',
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialTab?: QuickTab
}) {
  const toast = useToast()
  const navigate = useNavigate()
  const phase3Ready = usePhase3Ready()
  const { data: categories = [] } = useCategories()
  const { data: accounts = [] } = useAccounts()
  const createTransaction = useCreateTransaction()
  const createTransfer = useCreateTransfer()
  const registerLoan = useRegisterLoanIncome()
  const [tab, setTab] = useState<QuickTab>(initialTab)

  const expenseForm = useForm<QuickExpenseFormValues>({
    resolver: zodResolver(quickExpenseSchema),
    defaultValues: expenseDefaults([], []),
  })
  const incomeForm = useForm<QuickIncomeFormValues>({
    resolver: zodResolver(quickIncomeSchema),
    defaultValues: incomeDefaults([]),
  })
  const transferForm = useForm<TransferFormValues>({
    resolver: zodResolver(transferFormSchema),
    defaultValues: transferDefaults([]),
  })

  const dataRef = useRef({ categories, accounts })
  dataRef.current = { categories, accounts }
  const autoNameRef = useRef(suggestedIncomeName(todayISO()))
  const activeAccounts = accounts.filter((account) => account.isActive)
  const dataReady = categories.length > 0 && activeAccounts.length > 0
  const isPending =
    createTransaction.isPending || createTransfer.isPending || registerLoan.isPending

  const resetAll = (nextTab: QuickTab) => {
    const data = dataRef.current
    if (nextTab === 'expense') expenseForm.reset(expenseDefaults(data.categories, data.accounts))
    if (nextTab === 'income') {
      autoNameRef.current = suggestedIncomeName(todayISO())
      incomeForm.reset(incomeDefaults(data.accounts))
    }
    if (nextTab === 'transfer') transferForm.reset(transferDefaults(data.accounts))
  }

  useEffect(() => {
    if (!open) return
    setTab(initialTab)
    resetAll(initialTab)
  }, [open, initialTab, dataReady])

  const handleTabChange = (value: string) => {
    const next = value as QuickTab
    setTab(next)
    resetAll(next)
  }

  const goToAccounts = () => {
    onOpenChange(false)
    navigate('/cuentas')
  }

  const salaryCategory = findSalaryCategory(categories)
  const otherCategory = findOtherIncomeCategory(categories)
  const incomeKind = incomeForm.watch('incomeKind')
  const isLoan = incomeForm.watch('isLoan')
  const salarySuggestion = suggestedIncomeName(todayISO())

  const changeIncomeKind = (kind: 'salary' | 'other') => {
    incomeForm.setValue('incomeKind', kind, { shouldValidate: true })
    const currentName = incomeForm.getValues('name')
    if (kind === 'salary') {
      if (!currentName || currentName === autoNameRef.current || currentName === '') {
        const suggestion = suggestedIncomeName(incomeForm.getValues('date'))
        incomeForm.setValue('name', suggestion)
        autoNameRef.current = suggestion
      }
      incomeForm.setValue('isLoan', false)
      incomeForm.clearErrors('origin')
    } else if (currentName === autoNameRef.current || currentName === salarySuggestion) {
      incomeForm.setValue('name', '')
    }
  }

  const changeIncomeDate = (value: string) => {
    incomeForm.setValue('date', value)
    if (incomeForm.getValues('incomeKind') === 'salary') {
      const currentName = incomeForm.getValues('name')
      if (!currentName || currentName === autoNameRef.current) {
        const suggestion = suggestedIncomeName(value)
        incomeForm.setValue('name', suggestion)
        autoNameRef.current = suggestion
      }
    }
  }

  const submitExpense = expenseForm.handleSubmit(async (values) => {
    const amountCents = parseAmountInput(values.amount)
    if (!amountCents) return
    try {
      await createTransaction.mutateAsync({
        type: 'expense',
        status: 'settled',
        name: values.name,
        amountCents,
        date: values.date,
        accountId: values.accountId,
        categoryId: values.categoryId,
        expenseKind: 'variable',
        description: null,
        paidDate: values.date,
      })
      toast.success('Gasto guardado.')
      onOpenChange(false)
    } catch (error) {
      toast.error(toErrorMessage(error))
    }
  })

  const submitIncome = incomeForm.handleSubmit(async (values) => {
    const amountCents = parseAmountInput(values.amount)
    if (!amountCents) return
    const origin = values.origin?.trim() ?? ''
    const category = values.incomeKind === 'salary' ? salaryCategory : otherCategory
    if (!category) {
      toast.error('No se encontró la categoría de ingreso. Revísala en Configuración.')
      return
    }
    try {
      if (values.incomeKind === 'other' && values.isLoan && phase3Ready) {
        await registerLoan.mutateAsync({
          amountCents,
          date: values.date,
          name: values.name,
          accountId: values.accountId,
          origin,
        })
        toast.success('Préstamo registrado. Se creó la deuda asociada.')
      } else {
        await createTransaction.mutateAsync({
          type: 'income',
          status: 'settled',
          name: values.name,
          amountCents,
          date: values.date,
          accountId: values.accountId,
          categoryId: category.id,
          expenseKind: null,
          description: values.incomeKind === 'other' ? `Origen: ${origin}` : null,
          paidDate: values.date,
        })
        toast.success('Ingreso guardado.')
      }
      onOpenChange(false)
      if (values.incomeKind === 'salary') navigate('/quincenas')
    } catch (error) {
      toast.error(toErrorMessage(error))
    }
  })

  const submitTransfer = transferForm.handleSubmit(async (values) => {
    const amountCents = parseAmountInput(values.amount)
    if (!amountCents) return
    try {
      await createTransfer.mutateAsync({
        fromAccountId: values.fromAccountId,
        toAccountId: values.toAccountId,
        amountCents,
        date: values.date,
        description: values.description ?? undefined,
      })
      toast.success('Transferencia guardada.')
      onOpenChange(false)
    } catch (error) {
      toast.error(toErrorMessage(error))
    }
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Registrar movimiento</DialogTitle>
          <DialogDescription>Elige el tipo y completa solo lo necesario.</DialogDescription>
        </DialogHeader>

        {activeAccounts.length === 0 && (
          <div className="mb-4 rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
            <div className="flex items-start gap-2">
              <Wallet className="mt-0.5 size-4 shrink-0" />
              <div className="space-y-2">
                <p>Primero crea una cuenta.</p>
                <Button size="sm" variant="secondary" onClick={goToAccounts}>
                  <PlusCircle className="size-3.5" />
                  Crear cuenta
                </Button>
              </div>
            </div>
          </div>
        )}

        <Tabs value={tab} onValueChange={handleTabChange}>
          <TabsList className="w-full">
            <TabsTrigger value="expense">Gasto</TabsTrigger>
            <TabsTrigger value="income">Ingreso</TabsTrigger>
            <TabsTrigger value="transfer">Transferencia</TabsTrigger>
          </TabsList>

          <TabsContent value="expense">
            <form onSubmit={submitExpense} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Valor" htmlFor="quick-expense-amount" error={expenseForm.formState.errors.amount?.message}>
                  <Controller
                    control={expenseForm.control}
                    name="amount"
                    render={({ field }) => (
                      <CurrencyField
                        id="quick-expense-amount"
                        value={field.value}
                        onChange={field.onChange}
                        onBlur={field.onBlur}
                        autoFocus
                        invalid={Boolean(expenseForm.formState.errors.amount)}
                      />
                    )}
                  />
                </FormField>
                <FormField label="Fecha" htmlFor="quick-expense-date" error={expenseForm.formState.errors.date?.message}>
                  <Controller
                    control={expenseForm.control}
                    name="date"
                    render={({ field }) => (
                      <DateField id="quick-expense-date" value={field.value} onChange={field.onChange} />
                    )}
                  />
                </FormField>
              </div>

              <FormField label="Descripción" htmlFor="quick-expense-name" error={expenseForm.formState.errors.name?.message}>
                <Controller
                  control={expenseForm.control}
                  name="name"
                  render={({ field }) => (
                    <Input
                      id="quick-expense-name"
                      value={field.value}
                      onChange={field.onChange}
                      placeholder="Hamburguesa con Sharon"
                      maxLength={120}
                    />
                  )}
                />
              </FormField>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Categoría" htmlFor="quick-expense-category" error={expenseForm.formState.errors.categoryId?.message}>
                  <Controller
                    control={expenseForm.control}
                    name="categoryId"
                    render={({ field }) => (
                      <CategorySelect
                        id="quick-expense-category"
                        value={field.value}
                        onChange={field.onChange}
                        categories={categories}
                        kind="expense"
                      />
                    )}
                  />
                </FormField>
                <FormField label="Cuenta" htmlFor="quick-expense-account" error={expenseForm.formState.errors.accountId?.message}>
                  <Controller
                    control={expenseForm.control}
                    name="accountId"
                    render={({ field }) => (
                      <AccountSelect
                        id="quick-expense-account"
                        value={field.value}
                        onChange={field.onChange}
                        accounts={accounts}
                        ariaLabel="Cuenta de pago"
                      />
                    )}
                  />
                </FormField>
              </div>

              <DialogFooter>
                <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={isPending || !dataReady}>
                  {isPending && <Loader2 className="size-4 animate-spin" />}
                  Guardar gasto
                </Button>
              </DialogFooter>
            </form>
          </TabsContent>

          <TabsContent value="income">
            <form onSubmit={submitIncome} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Valor" htmlFor="quick-income-amount" error={incomeForm.formState.errors.amount?.message}>
                  <Controller
                    control={incomeForm.control}
                    name="amount"
                    render={({ field }) => (
                      <CurrencyField
                        id="quick-income-amount"
                        value={field.value}
                        onChange={field.onChange}
                        onBlur={field.onBlur}
                        autoFocus
                        invalid={Boolean(incomeForm.formState.errors.amount)}
                      />
                    )}
                  />
                </FormField>
                <FormField label="Fecha" htmlFor="quick-income-date" error={incomeForm.formState.errors.date?.message}>
                  <Controller
                    control={incomeForm.control}
                    name="date"
                    render={({ field }) => (
                      <DateField
                        id="quick-income-date"
                        value={field.value}
                        onChange={changeIncomeDate}
                      />
                    )}
                  />
                </FormField>
              </div>

              <FormField label="Categoría" error={incomeForm.formState.errors.incomeKind?.message}>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { value: 'salary', label: 'Salario' },
                      { value: 'other', label: 'Otros ingresos' },
                    ] as const
                  ).map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => changeIncomeKind(option.value)}
                      aria-pressed={incomeKind === option.value}
                      className={cn(
                        'h-10 rounded-xl border text-sm font-medium transition-colors',
                        incomeKind === option.value
                          ? 'border-primary/50 bg-primary/10 text-primary'
                          : 'border-border bg-surface text-muted hover:border-border-strong hover:text-foreground',
                      )}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </FormField>

              <FormField
                label={incomeKind === 'salary' ? 'Nombre del ingreso' : 'Nombre'}
                htmlFor="quick-income-name"
                error={incomeForm.formState.errors.name?.message}
              >
                <Controller
                  control={incomeForm.control}
                  name="name"
                  render={({ field }) => (
                    <Input
                      id="quick-income-name"
                      value={field.value}
                      onChange={field.onChange}
                      placeholder={incomeKind === 'salary' ? 'Quincena del 15 de diciembre' : 'Venta de bici'}
                      maxLength={120}
                    />
                  )}
                />
              </FormField>

              <FormField label="Cuenta donde recibes el dinero" htmlFor="quick-income-account" error={incomeForm.formState.errors.accountId?.message}>
                <Controller
                  control={incomeForm.control}
                  name="accountId"
                  render={({ field }) => (
                    <AccountSelect
                      id="quick-income-account"
                      value={field.value}
                      onChange={field.onChange}
                      accounts={accounts}
                      ariaLabel="Cuenta de destino"
                    />
                  )}
                />
              </FormField>

              {incomeKind === 'other' && (
                <>
                  <FormField
                    label="¿De dónde viene este dinero?"
                    htmlFor="quick-income-origin"
                    error={incomeForm.formState.errors.origin?.message}
                  >
                    <Controller
                      control={incomeForm.control}
                      name="origin"
                      render={({ field }) => (
                        <Input
                          id="quick-income-origin"
                          value={field.value ?? ''}
                          onChange={field.onChange}
                          placeholder="Venta de un producto, regalo, dinero que me debían…"
                          maxLength={160}
                        />
                      )}
                    />
                  </FormField>

                  {phase3Ready && (
                    <Controller
                      control={incomeForm.control}
                      name="isLoan"
                      render={({ field }) => (
                        <div className="space-y-2">
                          <button
                            type="button"
                            onClick={() => field.onChange(!field.value)}
                            aria-pressed={field.value}
                            className={cn(
                              'flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors',
                              field.value
                                ? 'border-warning/40 bg-warning/[0.08] text-foreground'
                                : 'border-border bg-surface text-muted hover:border-border-strong',
                            )}
                          >
                            <span>Debo devolver este dinero</span>
                            <span
                              className={cn(
                                'grid size-4 place-items-center rounded border text-[10px]',
                                field.value ? 'border-warning bg-warning text-background' : 'border-border-strong',
                              )}
                            >
                              {field.value ? '✓' : ''}
                            </span>
                          </button>
                          {isLoan && (
                            <p className="text-[11px] leading-relaxed text-warning">
                              Se creará una deuda por el mismo valor. No se contará como ingreso
                              ganado en las estadísticas.
                            </p>
                          )}
                        </div>
                      )}
                    />
                  )}
                </>
              )}

              <DialogFooter>
                <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={isPending || !dataReady || !salaryCategory || !otherCategory}
                >
                  {isPending && <Loader2 className="size-4 animate-spin" />}
                  Guardar ingreso
                </Button>
              </DialogFooter>
            </form>
          </TabsContent>

          <TabsContent value="transfer">
            <form onSubmit={submitTransfer} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Valor" htmlFor="quick-transfer-amount" error={transferForm.formState.errors.amount?.message}>
                  <Controller
                    control={transferForm.control}
                    name="amount"
                    render={({ field }) => (
                      <CurrencyField
                        id="quick-transfer-amount"
                        value={field.value}
                        onChange={field.onChange}
                        onBlur={field.onBlur}
                        autoFocus
                        invalid={Boolean(transferForm.formState.errors.amount)}
                      />
                    )}
                  />
                </FormField>
                <FormField label="Fecha" htmlFor="quick-transfer-date" error={transferForm.formState.errors.date?.message}>
                  <Controller
                    control={transferForm.control}
                    name="date"
                    render={({ field }) => (
                      <DateField id="quick-transfer-date" value={field.value} onChange={field.onChange} />
                    )}
                  />
                </FormField>
              </div>

              <FormField label="Desde" htmlFor="quick-transfer-from" error={transferForm.formState.errors.fromAccountId?.message}>
                <Controller
                  control={transferForm.control}
                  name="fromAccountId"
                  render={({ field }) => (
                    <AccountSelect
                      id="quick-transfer-from"
                      value={field.value}
                      onChange={field.onChange}
                      accounts={accounts}
                      ariaLabel="Cuenta de origen"
                    />
                  )}
                />
              </FormField>

              <FormField label="Hacia" htmlFor="quick-transfer-to" error={transferForm.formState.errors.toAccountId?.message}>
                <Controller
                  control={transferForm.control}
                  name="toAccountId"
                  render={({ field }) => (
                    <AccountSelect
                      id="quick-transfer-to"
                      value={field.value}
                      onChange={field.onChange}
                      accounts={accounts}
                      ariaLabel="Cuenta de destino"
                    />
                  )}
                />
              </FormField>

              <FormField label="Descripción (opcional)" htmlFor="quick-transfer-description">
                <Controller
                  control={transferForm.control}
                  name="description"
                  render={({ field }) => (
                    <Input
                      id="quick-transfer-description"
                      value={field.value ?? ''}
                      onChange={field.onChange}
                      placeholder="Para qué es la transferencia"
                      maxLength={300}
                    />
                  )}
                />
              </FormField>

              <p className="flex items-start gap-2 rounded-xl border border-border bg-surface/60 p-2.5 text-[11px] text-subtle">
                <ArrowLeftRight className="mt-0.5 size-3.5 shrink-0 text-info" />
                Mueve dinero entre tus cuentas. No es ingreso ni gasto.
              </p>

              <DialogFooter>
                <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={isPending || activeAccounts.length < 2}>
                  {isPending && <Loader2 className="size-4 animate-spin" />}
                  Transferir
                </Button>
              </DialogFooter>
            </form>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
