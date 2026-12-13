import { useEffect, useRef, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import { ArrowLeftRight, Loader2, PlusCircle, Wallet } from 'lucide-react'
import { AccountSelect } from '@/components/shared/entity-selects'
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useToast } from '@/components/ui/toast'
import { useAccounts } from '@/hooks/use-accounts'
import { useCategories } from '@/hooks/use-categories'
import { useCreateTransaction, useCreateTransfer } from '@/hooks/use-transactions'
import { todayISO } from '@/lib/dates'
import { parseAmountInput } from '@/lib/money'
import { resolvePayPeriod } from '@/domain/pay-periods'
import { toErrorMessage } from '@/lib/utils'
import type { Account, Category } from '@/types/domain'
import {
  transferFormSchema,
  transactionFormSchema,
  type TransactionFormValues,
  type TransferFormValues,
} from '../schemas'
import { TransactionFields } from './transaction-fields'

export type QuickTab = 'expense' | 'income' | 'transfer'

function transactionDefaults(
  type: 'income' | 'expense',
  categories: readonly Category[],
  accounts: readonly Account[],
): TransactionFormValues {
  return {
    name: '',
    amount: '',
    date: todayISO(),
    categoryId: categories.find((category) => category.kind === type && category.isActive)?.id ?? '',
    accountId: accounts.find((account) => account.isActive)?.id ?? '',
    status: 'settled',
    expenseKind: 'variable',
    payPeriod: resolvePayPeriod(todayISO(), { kind: type }).period,
    description: '',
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
  const { data: categories = [] } = useCategories()
  const { data: accounts = [] } = useAccounts()
  const createTransaction = useCreateTransaction()
  const createTransfer = useCreateTransfer()
  const [tab, setTab] = useState<QuickTab>(initialTab)

  const transactionForm = useForm<TransactionFormValues>({
    resolver: zodResolver(transactionFormSchema),
    defaultValues: transactionDefaults('expense', [], []),
  })
  const transferForm = useForm<TransferFormValues>({
    resolver: zodResolver(transferFormSchema),
    defaultValues: transferDefaults([]),
  })

  const dataRef = useRef({ categories, accounts })
  dataRef.current = { categories, accounts }
  const activeAccounts = accounts.filter((account) => account.isActive)
  const dataReady = categories.length > 0 && activeAccounts.length > 0
  const isPending = createTransaction.isPending || createTransfer.isPending

  useEffect(() => {
    if (!open) return
    setTab(initialTab)
    const data = dataRef.current
    transactionForm.reset(
      transactionDefaults(initialTab === 'income' ? 'income' : 'expense', data.categories, data.accounts),
    )
    transferForm.reset(transferDefaults(data.accounts))
  }, [open, initialTab, dataReady])

  const handleTabChange = (value: string) => {
    const nextTab = value as QuickTab
    setTab(nextTab)
    if (nextTab === 'transfer') {
      transferForm.reset(transferDefaults(accounts))
    } else {
      transactionForm.reset(transactionDefaults(nextTab, categories, accounts))
    }
  }

  const goToAccounts = () => {
    onOpenChange(false)
    navigate('/cuentas')
  }

  const submitTransaction = transactionForm.handleSubmit(async (values) => {
    const amountCents = parseAmountInput(values.amount)
    if (!amountCents || tab === 'transfer') return
    try {
      await createTransaction.mutateAsync({
        type: tab,
        status: 'settled',
        name: values.name,
        amountCents,
        date: values.date,
        accountId: values.accountId,
        categoryId: values.categoryId,
        expenseKind: tab === 'expense' ? 'variable' : null,
        description: values.description ?? null,
        payPeriod: values.payPeriod,
        paidDate: values.date,
      })
      toast.success(tab === 'income' ? 'Ingreso registrado.' : 'Gasto registrado.')
      onOpenChange(false)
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
        name: values.name,
      })
      toast.success('Transferencia registrada. No afecta tus ingresos ni gastos.')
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
          <DialogDescription>
            Registro rápido. La fecha de hoy se selecciona automáticamente y puedes cambiarla.
          </DialogDescription>
        </DialogHeader>

        {activeAccounts.length === 0 && (
          <div className="mb-4 rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
            <div className="flex items-start gap-2">
              <Wallet className="mt-0.5 size-4 shrink-0" />
              <div className="space-y-2">
                <p>Necesitas al menos una cuenta activa para registrar movimientos.</p>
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
            <form onSubmit={submitTransaction}>
              <TransactionFields
                form={transactionForm}
                type="expense"
                categories={categories}
                accounts={accounts}
                compact
              />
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
            <form onSubmit={submitTransaction}>
              <TransactionFields
                form={transactionForm}
                type="income"
                categories={categories}
                accounts={accounts}
                compact
              />
              <DialogFooter>
                <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={isPending || !dataReady}>
                  {isPending && <Loader2 className="size-4 animate-spin" />}
                  Guardar ingreso
                </Button>
              </DialogFooter>
            </form>
          </TabsContent>

          <TabsContent value="transfer">
            <form onSubmit={submitTransfer} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  label="Valor"
                  htmlFor="quick-transfer-amount"
                  error={transferForm.formState.errors.amount?.message}
                >
                  <Controller
                    control={transferForm.control}
                    name="amount"
                    render={({ field }) => (
                      <CurrencyField
                        id="quick-transfer-amount"
                        value={field.value}
                        onChange={field.onChange}
                        onBlur={field.onBlur}
                        invalid={Boolean(transferForm.formState.errors.amount)}
                      />
                    )}
                  />
                </FormField>
                <FormField
                  label="Fecha"
                  htmlFor="quick-transfer-date"
                  error={transferForm.formState.errors.date?.message}
                >
                  <Controller
                    control={transferForm.control}
                    name="date"
                    render={({ field }) => (
                      <DateField
                        id="quick-transfer-date"
                        value={field.value}
                        onChange={field.onChange}
                      />
                    )}
                  />
                </FormField>
              </div>

              <FormField
                label="Desde"
                htmlFor="quick-transfer-from"
                error={transferForm.formState.errors.fromAccountId?.message}
              >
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

              <FormField
                label="Hacia"
                htmlFor="quick-transfer-to"
                error={transferForm.formState.errors.toAccountId?.message}
              >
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

              <p className="flex items-start gap-2 rounded-xl border border-border bg-surface/60 p-2.5 text-[11px] text-subtle">
                <ArrowLeftRight className="mt-0.5 size-3.5 shrink-0 text-info" />
                Una transferencia mueve dinero entre tus cuentas, pero no cuenta como ingreso
                ni como gasto.
              </p>

              <DialogFooter>
                <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={isPending || activeAccounts.length < 2}
                >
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
