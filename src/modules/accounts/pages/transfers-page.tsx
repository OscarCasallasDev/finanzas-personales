import { useState } from 'react'
import { ArrowLeftRight, Plus, Trash2 } from 'lucide-react'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { PageHeader } from '@/components/shared/page-header'
import { PeriodSelector } from '@/components/shared/period-selector'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/shared/states'
import { TransactionListItem } from '@/components/shared/transaction-list-item'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useToast } from '@/components/ui/toast'
import { useAccounts } from '@/hooks/use-accounts'
import { usePeriod } from '@/hooks/use-period'
import { useDeleteTransaction, useTransactions } from '@/hooks/use-transactions'
import { computeAccountBalances, filterByPeriod } from '@/domain/financial'
import { formatCOP, sumCents } from '@/lib/money'
import { toErrorMessage } from '@/lib/utils'
import type { Transaction } from '@/types/domain'
import { TransferDialog } from '@/modules/accounts/components/transfer-dialog'

export function TransfersPage() {
  const { period } = usePeriod()
  const toast = useToast()
  const transactionsQuery = useTransactions()
  const accountsQuery = useAccounts()
  const deleteMutation = useDeleteTransaction()
  const [transferOpen, setTransferOpen] = useState(false)
  const [deleting, setDeleting] = useState<Transaction | null>(null)

  const transactions = transactionsQuery.data ?? []
  const accounts = accountsQuery.data ?? []
  const accountMap = new Map(accounts.map((account) => [account.id, account]))
  const balances = computeAccountBalances(accounts, transactions)

  const transfers = filterByPeriod(transactions, period)
    .filter((transaction) => transaction.type === 'transfer')
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
  const totalCents = sumCents(transfers.map((transaction) => transaction.amountCents))

  const loading = transactionsQuery.isPending || accountsQuery.isPending
  const error = transactionsQuery.error ?? accountsQuery.error

  if (loading) {
    return (
      <>
        <PageHeader title="Transferencias" description="Movimientos entre tus propias cuentas." />
        <LoadingBlock />
      </>
    )
  }

  if (error) {
    return (
      <>
        <PageHeader title="Transferencias" description="Movimientos entre tus propias cuentas." />
        <ErrorState
          message={toErrorMessage(error)}
          onRetry={() => {
            void transactionsQuery.refetch()
            void accountsQuery.refetch()
          }}
        />
      </>
    )
  }

  return (
    <>
      <PageHeader
        title="Transferencias"
        description="Mueve dinero entre tus cuentas. No es ingreso ni gasto."
        actions={
          <>
            <PeriodSelector />
            <Button onClick={() => setTransferOpen(true)}>
              <Plus className="size-4" />
              Nueva transferencia
            </Button>
          </>
        }
      />

      {transfers.length === 0 ? (
        <EmptyState
          icon={ArrowLeftRight}
          title="Sin transferencias este período"
          description="Cuando pases dinero de una cuenta a otra aparecerá aquí."
          action={
            <Button onClick={() => setTransferOpen(true)}>
              <Plus className="size-4" />
              Transferir
            </Button>
          }
        />
      ) : (
        <Card>
          <CardContent className="p-4 sm:p-5">
            <div className="mb-2 flex items-center justify-between gap-2 border-b border-border/70 pb-3">
              <p className="text-xs uppercase tracking-wide text-subtle">
                {transfers.length} {transfers.length === 1 ? 'transferencia' : 'transferencias'}
              </p>
              <p className="tabular text-sm font-medium">{formatCOP(totalCents)} movidos</p>
            </div>
            <div className="divide-y divide-border/70">
              {transfers.map((transaction) => (
                <div key={transaction.id} className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <TransactionListItem
                      transaction={transaction}
                      accountLabel={accountMap.get(transaction.accountId)?.name}
                      transferAccountLabel={
                        transaction.transferAccountId
                          ? accountMap.get(transaction.transferAccountId)?.name
                          : undefined
                      }
                    />
                  </div>
                  <Button
                    variant="ghost"
                    size="iconSm"
                    aria-label="Eliminar transferencia"
                    title="Eliminar transferencia"
                    className="text-expense hover:bg-expense/10"
                    onClick={() => setDeleting(transaction)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <TransferDialog
        open={transferOpen}
        onOpenChange={setTransferOpen}
        accounts={accounts}
        balances={balances}
      />

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Eliminar transferencia"
        description="Se eliminará la transferencia y los saldos de ambas cuentas volverán a su valor anterior."
        confirmLabel="Eliminar transferencia"
        isPending={deleteMutation.isPending}
        onConfirm={() => {
          if (!deleting) return
          deleteMutation.mutate(deleting.id, {
            onSuccess: () => {
              toast.success('Transferencia eliminada.')
              setDeleting(null)
            },
            onError: (mutationError) => toast.error(toErrorMessage(mutationError)),
          })
        }}
      />
    </>
  )
}
