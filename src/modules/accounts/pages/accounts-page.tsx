import { useMemo, useState } from 'react'
import {
  Archive,
  ArchiveRestore,
  ArrowLeftRight,
  Banknote,
  Landmark,
  List,
  Pencil,
  PiggyBank,
  Plus,
  Smartphone,
  Wallet,
} from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { EmptyState, ErrorState, LoadingCards } from '@/components/shared/states'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/progress'
import { useToast } from '@/components/ui/toast'
import { useAccounts, useSetAccountActive } from '@/hooks/use-accounts'
import { useCategories } from '@/hooks/use-categories'
import { useTransactions } from '@/hooks/use-transactions'
import {
  computeAccountBalances,
  netWorth,
  transactionsForAccount,
} from '@/domain/financial'
import { formatDateShort } from '@/lib/dates'
import { ACCOUNT_TYPE_LABELS } from '@/lib/labels'
import { formatCOP, sumCents } from '@/lib/money'
import { cn, toErrorMessage } from '@/lib/utils'
import type { Account } from '@/types/domain'
import type { AccountType } from '@/types/database'
import { AccountDialog } from '../components/account-dialog'
import { AccountMovementsDialog } from '../components/account-movements-dialog'
import { TransferDialog } from '../components/transfer-dialog'

const ACCOUNT_ICONS: Record<AccountType, typeof Wallet> = {
  cash: Banknote,
  nequi: Smartphone,
  daviplata: Smartphone,
  bank: Landmark,
  savings: PiggyBank,
  other: Wallet,
}

export function AccountsPage() {
  const toast = useToast()
  const accountsQuery = useAccounts()
  const transactionsQuery = useTransactions()
  const categoriesQuery = useCategories()
  const setActiveMutation = useSetAccountActive()

  const [accountOpen, setAccountOpen] = useState(false)
  const [editingAccount, setEditingAccount] = useState<Account | null>(null)
  const [transferOpen, setTransferOpen] = useState(false)
  const [transferFrom, setTransferFrom] = useState<string | undefined>(undefined)
  const [movementsAccount, setMovementsAccount] = useState<Account | null>(null)
  const [archivingAccount, setArchivingAccount] = useState<Account | null>(null)

  const accounts = accountsQuery.data ?? []
  const transactions = transactionsQuery.data ?? []
  const categories = categoriesQuery.data ?? []

  const balances = useMemo(
    () => computeAccountBalances(accounts, transactions),
    [accounts, transactions],
  )

  const activeAccounts = accounts.filter((account) => account.isActive)
  const totalNetWorth = netWorth(accounts, transactions)
  const savingsTotal = sumCents(
    activeAccounts
      .filter((account) => account.type === 'savings')
      .map((account) => balances.get(account.id) ?? 0),
  )
  const availableTotal = totalNetWorth - savingsTotal

  const sortedAccounts = [...accounts].sort((a, b) => {
    if (a.isActive !== b.isActive) return a.isActive ? -1 : 1
    return a.name.localeCompare(b.name, 'es')
  })

  const loading = accountsQuery.isPending || transactionsQuery.isPending
  const error = accountsQuery.error ?? transactionsQuery.error

  const openCreate = () => {
    setEditingAccount(null)
    setAccountOpen(true)
  }

  const openTransfer = (account?: Account) => {
    setTransferFrom(account?.id)
    setTransferOpen(true)
  }

  if (loading) {
    return (
      <>
        <PageHeader title="Cuentas" description="Saldos, transferencias y control de tus cuentas." />
        <LoadingCards count={3} />
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
        </div>
      </>
    )
  }

  if (error) {
    return (
      <>
        <PageHeader title="Cuentas" description="Saldos, transferencias y control de tus cuentas." />
        <ErrorState
          message={toErrorMessage(error)}
          onRetry={() => {
            void accountsQuery.refetch()
            void transactionsQuery.refetch()
          }}
        />
      </>
    )
  }

  return (
    <>
      <PageHeader
        title="Cuentas"
        description="El saldo actual se reconstruye con el saldo inicial y los movimientos confirmados de cada cuenta."
        actions={
          <>
            <Button variant="secondary" onClick={() => openTransfer()}>
              <ArrowLeftRight className="size-4" />
              Transferir
            </Button>
            <Button onClick={openCreate}>
              <Plus className="size-4" />
              Nueva cuenta
            </Button>
          </>
        }
      />

      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Card className="p-4">
            <p className="text-xs uppercase tracking-wide text-subtle">Patrimonio en cuentas</p>
            <p className="mt-1 tabular text-xl font-semibold">{formatCOP(totalNetWorth)}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs uppercase tracking-wide text-subtle">Disponible</p>
            <p className="mt-1 tabular text-xl font-semibold text-primary">{formatCOP(availableTotal)}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs uppercase tracking-wide text-subtle">En cuentas de ahorro</p>
            <p className="mt-1 tabular text-xl font-semibold text-income">{formatCOP(savingsTotal)}</p>
          </Card>
        </div>

        {accounts.length === 0 ? (
          <EmptyState
            icon={Wallet}
            title="Aún no tienes cuentas"
            description="Crea tu primera cuenta (efectivo, Nequi, Daviplata, banco…) y define su saldo inicial."
            action={
              <Button onClick={openCreate}>
                <Plus className="size-4" />
                Crear cuenta
              </Button>
            }
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {sortedAccounts.map((account) => {
              const balance = balances.get(account.id) ?? 0
              const Icon = ACCOUNT_ICONS[account.type]
              const movementsCount = transactionsForAccount(transactions, account.id).length
              return (
                <Card
                  key={account.id}
                  className={cn(
                    'p-5 transition-colors',
                    account.isActive ? 'hover:border-border-strong' : 'opacity-70',
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-elevated text-primary">
                        <Icon className="size-5" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{account.name}</p>
                        <p className="text-[11px] text-subtle">
                          {ACCOUNT_TYPE_LABELS[account.type]} · desde{' '}
                          {formatDateShort(account.initialBalanceDate)}
                        </p>
                      </div>
                    </div>
                    {!account.isActive && <Badge variant="muted">Archivada</Badge>}
                  </div>

                  <div className="mt-4">
                    <p className="text-[11px] uppercase tracking-wide text-subtle">Saldo actual</p>
                    <p
                      className={cn(
                        'tabular text-2xl font-semibold tracking-tight',
                        balance < 0 ? 'text-expense' : 'text-foreground',
                      )}
                    >
                      {formatCOP(balance)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-subtle">
                      Inicial {formatCOP(account.initialBalanceCents)} · {movementsCount}{' '}
                      {movementsCount === 1 ? 'movimiento' : 'movimientos'}
                    </p>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-3">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setMovementsAccount(account)}
                    >
                      <List className="size-3.5" />
                      Movimientos
                    </Button>
                    {account.isActive && (
                      <Button variant="ghost" size="sm" onClick={() => openTransfer(account)}>
                        <ArrowLeftRight className="size-3.5" />
                        Transferir
                      </Button>
                    )}
                    <div className="ml-auto flex items-center gap-0.5">
                      <Button
                        variant="ghost"
                        size="iconSm"
                        aria-label="Editar cuenta"
                        title="Editar"
                        onClick={() => {
                          setEditingAccount(account)
                          setAccountOpen(true)
                        }}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="iconSm"
                        aria-label={account.isActive ? 'Archivar cuenta' : 'Reactivar cuenta'}
                        title={account.isActive ? 'Archivar' : 'Reactivar'}
                        onClick={() => {
                          if (account.isActive) {
                            setArchivingAccount(account)
                          } else {
                            setActiveMutation.mutate(
                              { id: account.id, isActive: true },
                              {
                                onSuccess: () => toast.success('Cuenta reactivada.'),
                                onError: (mutationError) =>
                                  toast.error(toErrorMessage(mutationError)),
                              },
                            )
                          }
                        }}
                      >
                        {account.isActive ? (
                          <Archive className="size-4" />
                        ) : (
                          <ArchiveRestore className="size-4" />
                        )}
                      </Button>
                    </div>
                  </div>
                </Card>
              )
            })}
          </div>
        )}

        <p className="text-center text-[11px] text-subtle">
          Las cuentas archivadas se conservan con su historial, pero no suman al patrimonio
          total ni aparecen en los selectores de movimientos nuevos.
        </p>
      </div>

      <AccountDialog open={accountOpen} onOpenChange={setAccountOpen} account={editingAccount} />

      <TransferDialog
        open={transferOpen}
        onOpenChange={setTransferOpen}
        accounts={accounts}
        balances={balances}
        defaultFromAccountId={transferFrom}
      />

      <AccountMovementsDialog
        open={movementsAccount !== null}
        onOpenChange={(open) => !open && setMovementsAccount(null)}
        account={movementsAccount}
        transactions={transactions}
        accounts={accounts}
        categories={categories}
      />

      <ConfirmDialog
        open={archivingAccount !== null}
        onOpenChange={(open) => !open && setArchivingAccount(null)}
        title="Archivar cuenta"
        description={`"${archivingAccount?.name ?? ''}" dejará de contar para el patrimonio total y no aparecerá en los selectores. Sus movimientos se conservan y puedes reactivarla cuando quieras.`}
        confirmLabel="Archivar cuenta"
        destructive={false}
        isPending={setActiveMutation.isPending}
        onConfirm={() => {
          if (!archivingAccount) return
          setActiveMutation.mutate(
            { id: archivingAccount.id, isActive: false },
            {
              onSuccess: () => {
                toast.success('Cuenta archivada.')
                setArchivingAccount(null)
              },
              onError: (mutationError) => toast.error(toErrorMessage(mutationError)),
            },
          )
        }}
      />
    </>
  )
}
