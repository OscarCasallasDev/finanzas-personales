import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { formatDateShort } from '@/lib/dates'
import { formatCOP } from '@/lib/money'
import { cn } from '@/lib/utils'
import type { Category, Transaction } from '@/types/domain'

export function TransactionListItem({
  transaction,
  category,
  accountLabel,
  transferAccountLabel,
  className,
}: {
  transaction: Transaction
  category?: Category
  accountLabel?: string
  transferAccountLabel?: string
  className?: string
}) {
  const Icon =
    transaction.type === 'income'
      ? ArrowDownLeft
      : transaction.type === 'expense'
        ? ArrowUpRight
        : ArrowLeftRight

  const iconClasses =
    transaction.type === 'income'
      ? 'bg-income/10 text-income'
      : transaction.type === 'expense'
        ? 'bg-expense/10 text-expense'
        : 'bg-info/10 text-info'

  const amountClasses =
    transaction.type === 'income'
      ? 'text-income'
      : transaction.type === 'expense'
        ? 'text-expense'
        : 'text-foreground'

  const pendingLabel =
    transaction.status === 'pending'
      ? transaction.type === 'income'
        ? 'Esperado'
        : 'Pendiente'
      : null

  const meta =
    transaction.type === 'transfer'
      ? [`${accountLabel ?? '—'} → ${transferAccountLabel ?? '—'}`, formatDateShort(transaction.date)]
      : [category?.name ?? 'Sin categoría', accountLabel, formatDateShort(transaction.date)].filter(
          Boolean,
        )

  return (
    <div className={cn('flex items-center gap-3 py-3', className)}>
      <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl', iconClasses)}>
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-sm font-medium">{transaction.name}</p>
          {pendingLabel && <Badge variant="warning">{pendingLabel}</Badge>}
        </div>
        <p className="truncate text-xs text-subtle">
          {meta.join(' · ')}
        </p>
      </div>
      <div className="text-right">
        <p className={cn('tabular text-sm font-semibold', amountClasses)}>
          {transaction.type === 'income' ? '+' : transaction.type === 'expense' ? '-' : ''}
          {formatCOP(transaction.amountCents)}
        </p>
        <p className="text-[11px] capitalize text-subtle">
          {transaction.type === 'income'
            ? 'Ingreso'
            : transaction.type === 'expense'
              ? 'Gasto'
              : 'Transferencia'}
        </p>
      </div>
    </div>
  )
}
