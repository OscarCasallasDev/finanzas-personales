import { EmptyState } from '@/components/shared/states'
import { TransactionListItem } from '@/components/shared/transaction-list-item'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { computeAccountBalance, transactionsForAccount } from '@/domain/financial'
import { formatCOP } from '@/lib/money'
import { Receipt } from 'lucide-react'
import type { Account, Category, Transaction } from '@/types/domain'

export function AccountMovementsDialog({
  open,
  onOpenChange,
  account,
  transactions,
  accounts,
  categories,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  account: Account | null
  transactions: Transaction[]
  accounts: Account[]
  categories: Category[]
}) {
  const categoryMap = new Map(categories.map((category) => [category.id, category]))
  const accountMap = new Map(accounts.map((item) => [item.id, item]))
  const movements = account ? transactionsForAccount(transactions, account.id).slice(0, 60) : []
  const balance = account ? computeAccountBalance(account, transactions) : 0

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Movimientos · {account?.name ?? ''}</DialogTitle>
          <DialogDescription>
            Saldo actual calculado: <span className="font-medium text-foreground">{formatCOP(balance)}</span>
            {movements.length === 60 ? ' · Se muestran los últimos 60 movimientos.' : ''}
          </DialogDescription>
        </DialogHeader>

        {movements.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="Sin movimientos"
            description="Los ingresos, gastos y transferencias de esta cuenta aparecerán aquí."
          />
        ) : (
          <div className="divide-y divide-border/70">
            {movements.map((transaction) => (
              <TransactionListItem
                key={transaction.id}
                transaction={transaction}
                category={
                  transaction.categoryId ? categoryMap.get(transaction.categoryId) : undefined
                }
                accountLabel={accountMap.get(transaction.accountId)?.name}
                transferAccountLabel={
                  transaction.transferAccountId
                    ? accountMap.get(transaction.transferAccountId)?.name
                    : undefined
                }
              />
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
