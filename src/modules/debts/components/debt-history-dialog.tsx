import { Banknote, History, Trash2 } from 'lucide-react'
import { EmptyState } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { formatDateShort } from '@/lib/dates'
import { formatCOP } from '@/lib/money'
import type { Account, Debt, DebtPayment } from '@/types/domain'

export function DebtHistoryDialog({
  open,
  onOpenChange,
  debt,
  payments,
  accounts,
  onRequestDelete,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  debt: Debt | null
  payments: DebtPayment[]
  accounts: Account[]
  onRequestDelete: (payment: DebtPayment) => void
}) {
  const accountMap = new Map(accounts.map((account) => [account.id, account]))
  const items = debt
    ? payments
        .filter((payment) => payment.debtId === debt.id)
        .sort(
          (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
        )
    : []

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Pagos · {debt?.name ?? ''}</DialogTitle>
          <DialogDescription>
            Cada pago está enlazado a un gasto pagado. Eliminarlo borra ambos registros y
            recalcula el saldo pendiente.
          </DialogDescription>
        </DialogHeader>

        {items.length === 0 ? (
          <EmptyState
            icon={History}
            title="Sin pagos registrados"
            description="Cuando registres pagos a esta deuda aparecerán aquí."
          />
        ) : (
          <div className="divide-y divide-border/70">
            {items.map((payment) => (
              <div key={payment.id} className="flex items-start gap-3 py-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                  <Banknote className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="tabular text-sm font-medium">{formatCOP(payment.amountCents)}</p>
                  <p className="text-xs text-subtle">
                    {formatDateShort(payment.date)} ·{' '}
                    {accountMap.get(payment.accountId)?.name ?? 'Cuenta'}
                  </p>
                  {payment.note && <p className="mt-0.5 text-xs text-muted">{payment.note}</p>}
                </div>
                <Button
                  variant="ghost"
                  size="iconSm"
                  aria-label="Eliminar pago"
                  title="Eliminar pago"
                  className="text-expense hover:bg-expense/10"
                  onClick={() => onRequestDelete(payment)}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
