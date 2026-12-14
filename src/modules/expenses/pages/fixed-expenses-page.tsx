import { PageHeader } from '@/components/shared/page-header'
import { PeriodSelector } from '@/components/shared/period-selector'
import { ErrorState, LoadingBlock } from '@/components/shared/states'
import { useAccounts } from '@/hooks/use-accounts'
import { useCategories } from '@/hooks/use-categories'
import { useRecurringExpenses } from '@/hooks/use-recurring'
import { useTransactions } from '@/hooks/use-transactions'
import { toErrorMessage } from '@/lib/utils'
import { FixedExpensesTab } from '../components/fixed-expenses-tab'

export function FixedExpensesPage() {
  const transactionsQuery = useTransactions()
  const accountsQuery = useAccounts()
  const categoriesQuery = useCategories()
  const recurringQuery = useRecurringExpenses()

  const loading =
    transactionsQuery.isPending ||
    accountsQuery.isPending ||
    categoriesQuery.isPending ||
    recurringQuery.isPending
  const error =
    transactionsQuery.error ??
    accountsQuery.error ??
    categoriesQuery.error ??
    recurringQuery.error

  if (loading) {
    return (
      <>
        <PageHeader
          title="Gastos fijos"
          description="Suscripciones y servicios que pagas cada mes."
          actions={<PeriodSelector />}
        />
        <LoadingBlock />
      </>
    )
  }

  if (error) {
    return (
      <>
        <PageHeader
          title="Gastos fijos"
          description="Suscripciones y servicios que pagas cada mes."
          actions={<PeriodSelector />}
        />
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

  return (
    <>
      <PageHeader
        title="Gastos fijos"
        description="Suscripciones y servicios que pagas cada mes. Genera las obligaciones sin duplicarlas."
        actions={<PeriodSelector />}
      />
      <FixedExpensesTab
        transactions={transactionsQuery.data ?? []}
        accounts={accountsQuery.data ?? []}
        categories={categoriesQuery.data ?? []}
        recurringExpenses={recurringQuery.data ?? []}
      />
    </>
  )
}
