import { useMemo, useState } from 'react'
import {
  CheckCircle2,
  Pencil,
  Plus,
  Receipt,
  RotateCcw,
  Trash2,
  Zap,
} from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { PeriodSelector } from '@/components/shared/period-selector'
import { SearchInput } from '@/components/shared/search-input'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { CategoryDot } from '@/components/shared/entity-selects'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/shared/states'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useToast } from '@/components/ui/toast'
import { useQuickAdd } from '@/components/layout/app-shell'
import { useAccounts } from '@/hooks/use-accounts'
import { useCategories } from '@/hooks/use-categories'
import { usePeriod } from '@/hooks/use-period'
import { useRecurringExpenses } from '@/hooks/use-recurring'
import {
  useDeleteTransaction,
  useTransactions,
  useUpdateTransaction,
} from '@/hooks/use-transactions'
import {
  filterByPeriod,
  filterTransactions,
  sortTransactionsDesc,
} from '@/domain/financial'
import { formatDateShort, todayISO } from '@/lib/dates'
import { formatCOP, sumCents } from '@/lib/money'
import { toErrorMessage } from '@/lib/utils'
import type { Transaction } from '@/types/domain'
import type { TransactionInput } from '@/services/transactions.service'
import { TransactionFormDialog } from '@/modules/transactions/components/transaction-form-dialog'
import { FixedExpensesTab } from '../components/fixed-expenses-tab'

type StatusFilter = 'all' | 'settled' | 'pending'

function toInput(transaction: Transaction): TransactionInput {
  return {
    type: 'expense',
    status: transaction.status,
    name: transaction.name,
    amountCents: transaction.amountCents,
    date: transaction.date,
    accountId: transaction.accountId,
    categoryId: transaction.categoryId ?? '',
    expenseKind: 'variable',
    description: transaction.description,
    payPeriod: transaction.payPeriod,
    periodMonth: transaction.periodMonth,
    dueDate: transaction.dueDate,
    expectedAmountCents: transaction.expectedAmountCents,
    paidDate: transaction.paidDate,
  }
}

export function ExpensesPage() {
  const { period } = usePeriod()
  const { openQuickAdd } = useQuickAdd()
  const toast = useToast()
  const transactionsQuery = useTransactions()
  const accountsQuery = useAccounts()
  const categoriesQuery = useCategories()
  const recurringQuery = useRecurringExpenses()
  const updateMutation = useUpdateTransaction()
  const deleteMutation = useDeleteTransaction()

  const [tab, setTab] = useState('variables')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Transaction | null>(null)
  const [deleting, setDeleting] = useState<Transaction | null>(null)

  const transactions = transactionsQuery.data ?? []
  const accounts = accountsQuery.data ?? []
  const categories = categoriesQuery.data ?? []
  const recurringExpenses = recurringQuery.data ?? []
  const accountMap = new Map(accounts.map((account) => [account.id, account]))
  const categoryMap = new Map(categories.map((category) => [category.id, category]))

  const filtered = useMemo(() => {
    const inPeriod = filterByPeriod(transactions, period)
    const variables = inPeriod.filter(
      (transaction) => transaction.type === 'expense' && transaction.expenseKind === 'variable',
    )
    return sortTransactionsDesc(
      filterTransactions(variables, {
        status: statusFilter === 'all' ? undefined : statusFilter,
        categoryId: categoryFilter === 'all' ? undefined : categoryFilter,
        search,
      }),
    )
  }, [transactions, period, statusFilter, categoryFilter, search])

  const paidCents = sumCents(
    filtered.filter((transaction) => transaction.status === 'settled').map((t) => t.amountCents),
  )
  const pendingCents = sumCents(
    filtered.filter((transaction) => transaction.status === 'pending').map((t) => t.amountCents),
  )

  const loading =
    transactionsQuery.isPending ||
    accountsQuery.isPending ||
    categoriesQuery.isPending ||
    recurringQuery.isPending
  const error =
    transactionsQuery.error ?? accountsQuery.error ?? categoriesQuery.error ?? recurringQuery.error

  const openCreate = () => {
    setEditing(null)
    setFormOpen(true)
  }

  const openEdit = (transaction: Transaction) => {
    setEditing(transaction)
    setFormOpen(true)
  }

  const markStatus = (transaction: Transaction, status: 'pending' | 'settled') => {
    updateMutation.mutate(
      {
        id: transaction.id,
        input: {
          ...toInput(transaction),
          status,
          paidDate: status === 'settled' ? todayISO() : null,
        },
      },
      {
        onSuccess: () =>
          toast.success(status === 'settled' ? 'Gasto marcado como pagado.' : 'Gasto marcado como pendiente.'),
        onError: (mutationError) => toast.error(toErrorMessage(mutationError)),
      },
    )
  }

  if (loading) {
    return (
      <>
        <PageHeader title="Gastos" description="Controla tus gastos fijos y variables." />
        <LoadingBlock />
      </>
    )
  }

  if (error) {
    return (
      <>
        <PageHeader title="Gastos" description="Controla tus gastos fijos y variables." />
        <ErrorState
          message={toErrorMessage(error)}
          onRetry={() => {
            void transactionsQuery.refetch()
            void accountsQuery.refetch()
            void categoriesQuery.refetch()
            void recurringQuery.refetch()
          }}
        />
      </>
    )
  }

  const filtersActive = search.trim() !== '' || statusFilter !== 'all' || categoryFilter !== 'all'
  const expenseCategories = categories.filter((category) => category.kind === 'expense')

  return (
    <>
      <PageHeader
        title="Gastos"
        description="Gastos variables del día a día y obligaciones fijas recurrentes. Los pendientes no afectan tu saldo hasta pagarlos."
        actions={
          <>
            <PeriodSelector />
            <Button variant="secondary" onClick={() => openQuickAdd('expense')}>
              <Zap className="size-4" />
              Registro rápido
            </Button>
            <Button onClick={openCreate}>
              <Plus className="size-4" />
              Nuevo gasto
            </Button>
          </>
        }
      />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="variables">Variables</TabsTrigger>
          <TabsTrigger value="fixed">Fijos y recurrentes</TabsTrigger>
        </TabsList>

        <TabsContent value="variables">
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <Card className="p-4">
                <p className="text-xs uppercase tracking-wide text-subtle">Pagado (filtros)</p>
                <p className="mt-1 tabular text-xl font-semibold text-expense">
                  {formatCOP(paidCents)}
                </p>
              </Card>
              <Card className="p-4">
                <p className="text-xs uppercase tracking-wide text-subtle">Pendiente (filtros)</p>
                <p className="mt-1 tabular text-xl font-semibold text-warning">
                  {formatCOP(pendingCents)}
                </p>
              </Card>
              <Card className="p-4">
                <p className="text-xs uppercase tracking-wide text-subtle">Registros</p>
                <p className="mt-1 text-xl font-semibold">{filtered.length}</p>
              </Card>
            </div>

            <Card className="p-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <SearchInput
                  value={search}
                  onChange={setSearch}
                  placeholder="Buscar gasto por nombre…"
                  className="sm:flex-1"
                />
                <Select
                  value={statusFilter}
                  onValueChange={(value) => setStatusFilter(value as StatusFilter)}
                >
                  <SelectTrigger className="sm:w-[190px]" aria-label="Estado del gasto">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos los estados</SelectItem>
                    <SelectItem value="settled">Pagados</SelectItem>
                    <SelectItem value="pending">Pendientes</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                  <SelectTrigger className="sm:w-[200px]" aria-label="Categoría del gasto">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="max-h-72">
                    <SelectItem value="all">Todas las categorías</SelectItem>
                    {expenseCategories.map((category) => (
                      <SelectItem key={category.id} value={category.id}>
                        <span className="flex items-center gap-2">
                          <CategoryDot color={category.color} />
                          {category.name}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {filtersActive && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setSearch('')
                      setStatusFilter('all')
                      setCategoryFilter('all')
                    }}
                  >
                    Limpiar
                  </Button>
                )}
              </div>
            </Card>

            {filtered.length === 0 ? (
              <EmptyState
                icon={Receipt}
                title={filtersActive ? 'No hay gastos con estos filtros' : 'Sin gastos variables este mes'}
                description={
                  filtersActive
                    ? 'Cambia el período o ajusta los filtros de búsqueda.'
                    : 'Usa el registro rápido para guardar un gasto en segundos. La fecha de hoy se completa sola.'
                }
                action={
                  <Button onClick={filtersActive ? () => {
                    setSearch('')
                    setStatusFilter('all')
                    setCategoryFilter('all')
                  } : () => openQuickAdd('expense')}>
                    <Zap className="size-4" />
                    {filtersActive ? 'Limpiar filtros' : 'Registro rápido'}
                  </Button>
                }
              />
            ) : (
              <>
                <Card className="hidden overflow-hidden md:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Gasto</TableHead>
                        <TableHead>Categoría</TableHead>
                        <TableHead>Fecha</TableHead>
                        <TableHead>Cuenta</TableHead>
                        <TableHead>Estado</TableHead>
                        <TableHead className="text-right">Valor</TableHead>
                        <TableHead className="w-[110px] text-right">Acciones</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filtered.map((transaction) => {
                        const category = transaction.categoryId
                          ? categoryMap.get(transaction.categoryId)
                          : undefined
                        return (
                          <TableRow key={transaction.id}>
                            <TableCell>
                              <p className="font-medium">{transaction.name}</p>
                              {transaction.description && (
                                <p className="max-w-[260px] truncate text-xs text-subtle">
                                  {transaction.description}
                                </p>
                              )}
                            </TableCell>
                            <TableCell>
                              <span className="flex items-center gap-2 text-sm text-muted">
                                <CategoryDot color={category?.color ?? '#64748b'} />
                                {category?.name ?? 'Sin categoría'}
                              </span>
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-muted">
                              {formatDateShort(transaction.date)}
                            </TableCell>
                            <TableCell className="text-muted">
                              {accountMap.get(transaction.accountId)?.name ?? '—'}
                            </TableCell>
                            <TableCell>
                              {transaction.status === 'settled' ? (
                                <Badge variant="expense">Pagado</Badge>
                              ) : (
                                <Badge variant="warning">Pendiente</Badge>
                              )}
                            </TableCell>
                            <TableCell className="tabular text-right font-medium text-expense">
                              -{formatCOP(transaction.amountCents)}
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center justify-end gap-0.5">
                                {transaction.status === 'settled' ? (
                                  <Button
                                    variant="ghost"
                                    size="iconSm"
                                    title="Marcar como pendiente"
                                    aria-label="Marcar como pendiente"
                                    onClick={() => markStatus(transaction, 'pending')}
                                  >
                                    <RotateCcw className="size-4" />
                                  </Button>
                                ) : (
                                  <Button
                                    variant="ghost"
                                    size="iconSm"
                                    title="Marcar como pagado"
                                    aria-label="Marcar como pagado"
                                    onClick={() => markStatus(transaction, 'settled')}
                                  >
                                    <CheckCircle2 className="size-4 text-income" />
                                  </Button>
                                )}
                                <Button
                                  variant="ghost"
                                  size="iconSm"
                                  onClick={() => openEdit(transaction)}
                                  aria-label="Editar gasto"
                                  title="Editar"
                                >
                                  <Pencil className="size-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="iconSm"
                                  onClick={() => setDeleting(transaction)}
                                  aria-label="Eliminar gasto"
                                  title="Eliminar"
                                  className="text-expense hover:bg-expense/10"
                                >
                                  <Trash2 className="size-4" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </Card>

                <div className="space-y-2 md:hidden">
                  {filtered.map((transaction) => {
                    const category = transaction.categoryId
                      ? categoryMap.get(transaction.categoryId)
                      : undefined
                    return (
                      <Card key={transaction.id} className="p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">{transaction.name}</p>
                            <p className="mt-0.5 text-xs text-subtle">
                              {category?.name ?? 'Sin categoría'} ·{' '}
                              {accountMap.get(transaction.accountId)?.name ?? '—'}
                            </p>
                            <p className="text-xs text-subtle">{formatDateShort(transaction.date)}</p>
                          </div>
                          <div className="text-right">
                            <p className="tabular text-sm font-semibold text-expense">
                              -{formatCOP(transaction.amountCents)}
                            </p>
                            {transaction.status === 'settled' ? (
                              <Badge variant="expense">Pagado</Badge>
                            ) : (
                              <Badge variant="warning">Pendiente</Badge>
                            )}
                          </div>
                        </div>
                        <div className="mt-3 flex items-center justify-end gap-1 border-t border-border/70 pt-2">
                          {transaction.status === 'settled' ? (
                            <Button variant="ghost" size="sm" onClick={() => markStatus(transaction, 'pending')}>
                              <RotateCcw className="size-3.5" />
                              Pendiente
                            </Button>
                          ) : (
                            <Button variant="ghost" size="sm" onClick={() => markStatus(transaction, 'settled')}>
                              <CheckCircle2 className="size-3.5 text-income" />
                              Pagado
                            </Button>
                          )}
                          <Button variant="ghost" size="iconSm" onClick={() => openEdit(transaction)} aria-label="Editar gasto">
                            <Pencil className="size-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="iconSm"
                            onClick={() => setDeleting(transaction)}
                            aria-label="Eliminar gasto"
                            className="text-expense hover:bg-expense/10"
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                      </Card>
                    )
                  })}
                </div>
              </>
            )}
          </div>
        </TabsContent>

        <TabsContent value="fixed">
          <FixedExpensesTab
            transactions={transactions}
            accounts={accounts}
            categories={categories}
            recurringExpenses={recurringExpenses}
          />
        </TabsContent>
      </Tabs>

      <TransactionFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        type="expense"
        transaction={editing}
        defaultExpenseKind="variable"
      />

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Eliminar gasto"
        description={`Se eliminará "${deleting?.name ?? ''}" de forma permanente. Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar gasto"
        isPending={deleteMutation.isPending}
        onConfirm={() => {
          if (!deleting) return
          deleteMutation.mutate(deleting.id, {
            onSuccess: () => {
              toast.success('Gasto eliminado.')
              setDeleting(null)
            },
            onError: (mutationError) => toast.error(toErrorMessage(mutationError)),
          })
        }}
      />
    </>
  )
}
