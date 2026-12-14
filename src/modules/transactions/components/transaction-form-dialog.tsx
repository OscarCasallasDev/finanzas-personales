import { useEffect, useRef } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Loader2 } from 'lucide-react'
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
import { useAccounts } from '@/hooks/use-accounts'
import { useCategories } from '@/hooks/use-categories'
import { useCreateTransaction, useUpdateTransaction } from '@/hooks/use-transactions'
import { todayISO } from '@/lib/dates'
import { formatCentsForInput, parseAmountInput } from '@/lib/money'
import { resolvePayPeriod } from '@/domain/pay-periods'
import { getIncomeFormCategories } from '@/lib/categories'
import { toErrorMessage } from '@/lib/utils'
import type { Account, Category, Transaction } from '@/types/domain'
import type { TransactionInput } from '@/services/transactions.service'
import { transactionFormSchema, type TransactionFormValues } from '../schemas'
import { TransactionFields } from './transaction-fields'

type TransactionType = 'income' | 'expense'
type ExpenseKindValue = 'fixed' | 'variable'

type InitialTransactionValues = {
  date?: string
  amountCents?: number
  categoryId?: string
  accountId?: string
}

function buildDefaults(
  type: TransactionType,
  categories: readonly Category[],
  accounts: readonly Account[],
  transaction?: Transaction | null,
  defaultExpenseKind?: ExpenseKindValue,
  initial?: InitialTransactionValues,
): TransactionFormValues {
  const expenseKind: ExpenseKindValue =
    transaction?.expenseKind === 'fixed' || transaction?.expenseKind === 'variable'
      ? transaction.expenseKind
      : (defaultExpenseKind ?? 'variable')
  const date = transaction?.date ?? initial?.date ?? todayISO()

  return {
    name: transaction?.name ?? '',
    amount: transaction
      ? formatCentsForInput(transaction.amountCents)
      : initial?.amountCents
        ? formatCentsForInput(initial.amountCents)
        : '',
    date,
    categoryId:
      transaction?.categoryId ??
      initial?.categoryId ??
      categories.find((category) => category.kind === type && category.isActive)?.id ??
      '',
    accountId:
      transaction?.accountId ??
      initial?.accountId ??
      accounts.find((account) => account.isActive)?.id ??
      '',
    status: transaction?.status ?? 'settled',
    expenseKind,
    payPeriod: transaction?.payPeriod ?? resolvePayPeriod(date, { kind: type }).period,
    description: transaction?.description ?? '',
  }
}

export function TransactionFormDialog({
  open,
  onOpenChange,
  type,
  transaction,
  defaultExpenseKind,
  initialValues,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  type: TransactionType
  transaction?: Transaction | null
  defaultExpenseKind?: ExpenseKindValue
  initialValues?: InitialTransactionValues
}) {
  const toast = useToast()
  const { data: categories = [] } = useCategories()
  const { data: accounts = [] } = useAccounts()
  const createMutation = useCreateTransaction()
  const updateMutation = useUpdateTransaction()
  const isPending = createMutation.isPending || updateMutation.isPending
  const formCategories = type === 'income' ? getIncomeFormCategories(categories) : categories

  const form = useForm<TransactionFormValues>({
    resolver: zodResolver(transactionFormSchema),
    defaultValues: buildDefaults(type, formCategories, accounts, transaction, defaultExpenseKind),
  })

  const dataRef = useRef({ categories: formCategories, accounts })
  dataRef.current = { categories: formCategories, accounts }
  const initialRef = useRef(initialValues)
  initialRef.current = initialValues
  const dataReady = formCategories.length > 0 && accounts.length > 0

  useEffect(() => {
    if (!open) return
    form.reset(
      buildDefaults(
        type,
        dataRef.current.categories,
        dataRef.current.accounts,
        transaction,
        defaultExpenseKind,
        initialRef.current,
      ),
    )
    // Solo se reinicia al abrir o cambiar el registro editado.
  }, [open, transaction, type, defaultExpenseKind, dataReady, form])

  const onSubmit = form.handleSubmit(async (values) => {
    const amountCents = parseAmountInput(values.amount)
    if (!amountCents) return

    const input: TransactionInput = {
      type,
      status: values.status,
      name: values.name,
      amountCents,
      date: values.date,
      accountId: values.accountId,
      categoryId: values.categoryId,
      expenseKind: type === 'expense' ? values.expenseKind : null,
      description: values.description ?? null,
      payPeriod: values.payPeriod,
      dueDate: transaction?.dueDate ?? null,
      expectedAmountCents: transaction?.expectedAmountCents ?? null,
      paidDate: values.status === 'settled' ? (transaction?.paidDate ?? values.date) : null,
    }

    try {
      if (transaction) {
        await updateMutation.mutateAsync({ id: transaction.id, input })
        toast.success('Movimiento actualizado.')
      } else {
        await createMutation.mutateAsync(input)
        toast.success(type === 'income' ? 'Ingreso registrado.' : 'Gasto registrado.')
      }
      onOpenChange(false)
    } catch (error) {
      toast.error(toErrorMessage(error))
    }
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {transaction
              ? type === 'income'
                ? 'Editar ingreso'
                : 'Editar gasto'
              : type === 'income'
                ? 'Nuevo ingreso'
                : 'Nuevo gasto'}
          </DialogTitle>
          <DialogDescription>
            {type === 'income'
              ? 'Solo los ingresos recibidos aumentan el saldo de la cuenta.'
              : 'Los gastos pendientes no afectan el saldo hasta marcarlos como pagados.'}
          </DialogDescription>
        </DialogHeader>

        {accounts.length === 0 && (
          <p className="mb-4 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
            No hay cuentas creadas. Crea una cuenta antes de registrar movimientos.
          </p>
        )}

        <form onSubmit={onSubmit} className="space-y-5">
          <TransactionFields
            form={form}
            type={type}
            categories={formCategories}
            accounts={accounts}
            includeInactiveOptions={Boolean(transaction)}
            lockDate={Boolean(transaction?.recurringExpenseId)}
          />

          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => onOpenChange(false)}
              disabled={isPending}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={isPending || accounts.length === 0}>
              {isPending && <Loader2 className="size-4 animate-spin" />}
              {transaction ? 'Guardar cambios' : 'Guardar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
