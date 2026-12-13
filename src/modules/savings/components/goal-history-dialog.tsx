import { ArrowLeftRight, History, PiggyBank, Trash2 } from 'lucide-react'
import { EmptyState } from '@/components/shared/states'
import { Badge } from '@/components/ui/badge'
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
import type { Account, SavingsContribution, SavingsGoal } from '@/types/domain'

export function GoalHistoryDialog({
  open,
  onOpenChange,
  goal,
  contributions,
  accounts,
  onRequestDelete,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  goal: SavingsGoal | null
  contributions: SavingsContribution[]
  accounts: Account[]
  onRequestDelete: (contribution: SavingsContribution) => void
}) {
  const accountMap = new Map(accounts.map((account) => [account.id, account]))
  const items = goal
    ? contributions
        .filter((contribution) => contribution.goalId === goal.id)
        .sort(
          (a, b) =>
            b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
        )
    : []

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Historial de aportes · {goal?.name ?? ''}</DialogTitle>
          <DialogDescription>
            Los aportes transferidos también crean una transferencia entre tus cuentas.
          </DialogDescription>
        </DialogHeader>

        {items.length === 0 ? (
          <EmptyState
            icon={History}
            title="Sin aportes registrados"
            description="Cuando registres aportes a esta meta aparecerán aquí."
          />
        ) : (
          <div className="divide-y divide-border/70">
            {items.map((contribution) => (
              <div key={contribution.id} className="flex items-start gap-3 py-3">
                <span
                  className={
                    contribution.isTransfer
                      ? 'grid size-9 shrink-0 place-items-center rounded-xl bg-info/10 text-info'
                      : 'grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary'
                  }
                >
                  {contribution.isTransfer ? (
                    <ArrowLeftRight className="size-4" />
                  ) : (
                    <PiggyBank className="size-4" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="tabular text-sm font-medium">
                      {formatCOP(contribution.amountCents)}
                    </p>
                    <Badge variant={contribution.isTransfer ? 'info' : 'default'}>
                      {contribution.isTransfer ? 'Transferido' : 'Reservado'}
                    </Badge>
                  </div>
                  <p className="text-xs text-subtle">
                    {formatDateShort(contribution.date)}
                    {contribution.accountId
                      ? ` · desde ${accountMap.get(contribution.accountId)?.name ?? 'cuenta'}`
                      : ''}
                  </p>
                  {contribution.note && (
                    <p className="mt-0.5 text-xs text-muted">{contribution.note}</p>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="iconSm"
                  aria-label="Eliminar aporte"
                  title="Eliminar aporte"
                  className="text-expense hover:bg-expense/10"
                  onClick={() => onRequestDelete(contribution)}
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
