import { useMemo, useState } from 'react'
import { CheckCircle2, Pencil, Plus, Receipt, Trash2 } from 'lucide-react'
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
import { useToast } from '@/components/ui/toast'
import { useQuickAdd } from '@/components/layout/app-shell'
import { useAccounts } from '@/hooks/use-accounts'
import { useCategories } from '@/hooks/use-categories'
import { usePeriod } from '@/hooks/use-period'
import { useTransactions, useUpdateTransaction, useDeleteTransaction } from '@/hooks/use-transactions'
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

type StatusFilter = 'all' | 'settled' | 'pending'

function toInput(transaction: Transaction): TransactionInput {
  return {
    type: 'income',
    status: transaction.status,
    name: transaction.name,
    amountCents: transaction.amountCents,
    date: transaction.date,
    accountId: transaction.accountId,
    categoryId: transaction.categoryId ?? '',
    expenseKind: null,
    description: transaction.description,
    payPeriod: transaction.payPeriod,
    periodMonth: transaction.periodMonth,
    dueDate: transaction.dueDate,
    expectedAmountCents: transaction.expectedAmountCents,
    paidDate: transaction.paidDate,
  }
}

export function IncomesPage() {
  const { period } = usePeriod()
  const toast = useToast()
  const { openQuickAdd } = useQuickAdd()
  const transactionsQuery = useTransactions()
  const accountsQuery = useAccounts()
  const categoriesQuery = useCategories()
  const updateMutation = useUpdateTransaction()
  const deleteMutation = useDeleteTransaction()

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Transaction | null>(null)
  const [deleting, setDeleting] = useState<Transaction | null>(null)

  const transactions = transactionsQuery.data ?? []
  const accounts = accountsQuery.data ?? []
  const categories = categoriesQuery.data ?? []
  const accountMap = new Map(accounts.map((account) => [account.id, account]))
  const categoryMap = new Map(categories.map((category) => [category.id, category]))

  const filtered = useMemo(() => {
    const inPeriod = filterByPeriod(transactions, period)
    const byType = inPeriod.filter((transaction) => transaction.type === 'income')
    return sortTransactionsDesc(
      filterTransactions(byType, {
        status: statusFilter === 'all' ? undefined : statusFilter,
        categoryId: categoryFilter === 'all' ? undefined : categoryFilter,
        search,
      }),
    )
  }, [transactions, period, statusFilter, categoryFilter, search])

  const receivedCents = sumCents(
    filtered
      .filter((transaction) => transaction.status === 'settled' && !transaction.isLoanIncome)
      .map((t) => t.amountCents),
  )
  const loanCents = sumCents(
    filtered.filter((transaction) => transaction.isLoanIncome).map((t) => t.amountCents),
  )
  const expectedCents = sumCents(
    filtered.filter((transaction) => transaction.status === 'pending').map((t) => t.amountCents),
  )

  const loading =
    transactionsQuery.isPending || accountsQuery.isPending || categoriesQuery.isPending
  const error = transactionsQuery.error ?? accountsQuery.error ?? categoriesQuery.error

  const openCreate = () => {
    setEditing(null)
    openQuickAdd('income')
  }

  const openEdit = (transaction: Transaction) => {
    setEditing(transaction)
    setFormOpen(true)
  }

  const markReceived = (transaction: Transaction) => {
    updateMutation.mutate(
      { id: transaction.id, input: { ...toInput(transaction), status: 'settled', paidDate: todayISO() } },
      {
        onSuccess: () => toast.success('Ingreso marcado como recibido.'),
        onError: (mutationError) => toast.error(toErrorMessage(mutationError)),
      },
    )
  }

  const confirmDelete = () => {
    if (!deleting) return
    deleteMutation.mutate(deleting.id, {
      onSuccess: () => {
        toast.success('Ingreso eliminado.')
        setDeleting(null)
      },
      onError: (mutationError) => toast.error(toErrorMessage(mutationError)),
    })
  }

  if (loading) {
    return (
      <>
        <PageHeader title="Ingresos" description="Registra y controla el dinero que ingresa." />
        <LoadingBlock />
      </>
    )
  }

  if (error) {
    return (
      <>
        <PageHeader title="Ingresos" description="Registra y controla el dinero que ingresa." />
        <ErrorState
          message={toErrorMessage(error)}
          onRetry={() => {
            void transactionsQuery.refetch()
            void accountsQuery.refetch()
            void categoriesQuery.refetch()
          }}
        />
      </>
    )
  }

  const filtersActive = search.trim() !== '' || statusFilter !== 'all' || categoryFilter !== 'all'
  const incomeCategories = categories.filter((category) => category.kind === 'income')

  return (
    <>
      <PageHeader
        title="Ingresos"
        description="Solo los ingresos recibidos aumentan el saldo de tus cuentas. Los esperados se muestran como previsión."
        actions={
          <>
            <PeriodSelector />
            <Button onClick={openCreate}>
              <Plus className="size-4" />
              Nuevo ingreso
            </Button>
          </>
        }
      />

      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Card className="p-4">
            <p className="text-xs uppercase tracking-wide text-subtle">Recibido (filtros)</p>
            <p className="mt-1 tabular text-xl font-semibold text-income">
              {formatCOP(receivedCents)}
            </p>
            {loanCents > 0 && (
              <p className="mt-0.5 text-[11px] text-subtle">
                Préstamos: {formatCOP(loanCents)} (no cuentan como ingreso ganado)
              </p>
            )}
          </Card>
          <Card className="p-4">
            <p className="text-xs uppercase tracking-wide text-subtle">Esperado (filtros)</p>
            <p className="mt-1 tabular text-xl font-semibold text-warning">
              {formatCOP(expectedCents)}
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
              placeholder="Buscar por nombre…"
              className="sm:flex-1"
            />
            <Select
              value={statusFilter}
              onValueChange={(value) => setStatusFilter(value as StatusFilter)}
            >
              <SelectTrigger className="sm:w-[190px]" aria-label="Estado del ingreso">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos los estados</SelectItem>
                <SelectItem value="settled">Recibidos</SelectItem>
                <SelectItem value="pending">Esperados</SelectItem>
              </SelectContent>
            </Select>
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="sm:w-[200px]" aria-label="Categoría del ingreso">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-72">
                <SelectItem value="all">Todas las categorías</SelectItem>
                {incomeCategories.map((category) => (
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
            title={filtersActive ? 'No hay ingresos con estos filtros' : 'Aún no hay ingresos este mes'}
            description={
              filtersActive
                ? 'Prueba con otro período, estado o término de búsqueda.'
                : 'Registra tu salario, freelance u otros ingresos para empezar a calcular tu balance.'
            }
            action={
              <Button onClick={filtersActive ? () => {
                setSearch('')
                setStatusFilter('all')
                setCategoryFilter('all')
              } : openCreate}>
                <Plus className="size-4" />
                {filtersActive ? 'Limpiar filtros' : 'Registrar ingreso'}
              </Button>
            }
          />
        ) : (
          <>
            <Card className="hidden overflow-hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Ingreso</TableHead>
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
                    const account = accountMap.get(transaction.accountId)
                    return (
                      <TableRow key={transaction.id}>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-medium">{transaction.name}</p>
                            {transaction.isLoanIncome && <Badge variant="info">Préstamo</Badge>}
                          </div>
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
                        <TableCell className="text-muted">{account?.name ?? '—'}</TableCell>
                        <TableCell>
                          {transaction.status === 'settled' ? (
                            <Badge variant="income">Recibido</Badge>
                          ) : (
                            <Badge variant="warning">Esperado</Badge>
                          )}
                        </TableCell>
                        <TableCell className="tabular text-right font-medium text-income">
                          +{formatCOP(transaction.amountCents)}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center justify-end gap-0.5">
                            {transaction.status === 'pending' && (
                              <Button
                                variant="ghost"
                                size="iconSm"
                                title="Marcar como recibido"
                                aria-label="Marcar como recibido"
                                onClick={() => markReceived(transaction)}
                                disabled={updateMutation.isPending}
                              >
                                <CheckCircle2 className="size-4 text-income" />
                              </Button>
                            )}
                            {!transaction.isLoanIncome && (
                              <>
                                <Button
                                  variant="ghost"
                                  size="iconSm"
                                  onClick={() => openEdit(transaction)}
                                  aria-label="Editar ingreso"
                                  title="Editar"
                                >
                                  <Pencil className="size-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="iconSm"
                                  onClick={() => setDeleting(transaction)}
                                  aria-label="Eliminar ingreso"
                                  title="Eliminar"
                                  className="text-expense hover:bg-expense/10"
                                >
                                  <Trash2 className="size-4" />
                                </Button>
                              </>
                            )}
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
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-medium">{transaction.name}</p>
                          {transaction.isLoanIncome && <Badge variant="info">Préstamo</Badge>}
                        </div>
                        <p className="mt-0.5 text-xs text-subtle">
                          {category?.name ?? 'Sin categoría'} ·{' '}
                          {accountMap.get(transaction.accountId)?.name ?? '—'}
                        </p>
                        <p className="text-xs text-subtle">{formatDateShort(transaction.date)}</p>
                      </div>
                      <div className="text-right">
                        <p className="tabular text-sm font-semibold text-income">
                          +{formatCOP(transaction.amountCents)}
                        </p>
                        {transaction.status === 'settled' ? (
                          <Badge variant="income">Recibido</Badge>
                        ) : (
                          <Badge variant="warning">Esperado</Badge>
                        )}
                      </div>
                    </div>
                    <div className="mt-3 flex items-center justify-end gap-1 border-t border-border/70 pt-2">
                      {transaction.status === 'pending' && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => markReceived(transaction)}
                          disabled={updateMutation.isPending}
                        >
                          <CheckCircle2 className="size-3.5 text-income" />
                          Recibido
                        </Button>
                      )}
                      {!transaction.isLoanIncome && (
                        <>
                          <Button variant="ghost" size="iconSm" onClick={() => openEdit(transaction)} aria-label="Editar ingreso">
                            <Pencil className="size-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="iconSm"
                            onClick={() => setDeleting(transaction)}
                            aria-label="Eliminar ingreso"
                            className="text-expense hover:bg-expense/10"
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </>
                      )}
                    </div>
                  </Card>
                )
              })}
            </div>
          </>
        )}
      </div>

      <TransactionFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        type="income"
        transaction={editing}
      />

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Eliminar ingreso"
        description={`Se eliminará "${deleting?.name ?? ''}" de forma permanente. Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar ingreso"
        onConfirm={confirmDelete}
        isPending={deleteMutation.isPending}
      />
    </>
  )
}
