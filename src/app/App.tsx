import { useEffect } from 'react'
import { Route, Routes } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useSession } from '@/hooks/use-session'
import { PeriodProvider } from '@/hooks/use-period'
import { supabaseConfig } from '@/lib/env'
import { queryKeys } from '@/lib/query-keys'
import { supabase } from '@/lib/supabase'
import { LoginPage } from './login-page'
import { toErrorMessage } from '@/lib/utils'
import { AppShell } from '@/components/layout/app-shell'
import { AccountsPage } from '@/modules/accounts/pages/accounts-page'
import { TransfersPage } from '@/modules/accounts/pages/transfers-page'
import { BudgetsPage } from '@/modules/budgets/pages/budgets-page'
import { FinancialCalendarPage } from '@/modules/calendar/pages/financial-calendar-page'
import { CreditCardPage } from '@/modules/credit-card/pages/credit-card-page'
import { DashboardPage } from '@/modules/dashboard/pages/dashboard-page'
import { DebtsPage } from '@/modules/debts/pages/debts-page'
import { ExpensesPage } from '@/modules/expenses/pages/expenses-page'
import { FixedExpensesPage } from '@/modules/expenses/pages/fixed-expenses-page'
import { IncomesPage } from '@/modules/incomes/pages/incomes-page'
import { QuincenasPage } from '@/modules/quincenas/pages/quincenas-page'
import { ReportsPage } from '@/modules/reports/pages/reports-page'
import { ReservationsPage } from '@/modules/reservas/pages/reservations-page'
import { SavingsPage } from '@/modules/savings/pages/savings-page'
import { SettingsPage } from '@/modules/settings/pages/settings-page'
import { NotFoundPage } from './not-found'
import { SetupScreen } from './setup-screen'
import { FatalErrorScreen, SplashScreen } from './splash'

function AuthenticatedApp() {
  const session = useSession()
  const queryClient = useQueryClient()

  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (nextSession?.user.is_anonymous) return
      queryClient.setQueryData(queryKeys.session, nextSession)
    })
    return () => data.subscription.unsubscribe()
  }, [queryClient])

  if (session.isPending) return <SplashScreen />

  if (session.isError) {
    return (
      <FatalErrorScreen
        message={toErrorMessage(session.error)}
        onRetry={() => void session.refetch()}
      />
    )
  }

  if (!session.data) return <LoginPage />

  return (
    <PeriodProvider>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<DashboardPage />} />
          <Route path="quincenas" element={<QuincenasPage />} />
          <Route path="calendario" element={<FinancialCalendarPage />} />
          <Route path="ingresos" element={<IncomesPage />} />
          <Route path="gastos" element={<ExpensesPage />} />
          <Route path="gastos-fijos" element={<FixedExpensesPage />} />
          <Route path="transferencias" element={<TransfersPage />} />
          <Route path="cuentas" element={<AccountsPage />} />
          <Route path="presupuestos" element={<BudgetsPage />} />
          <Route path="ahorros" element={<SavingsPage />} />
          <Route path="reservas" element={<ReservationsPage />} />
          <Route path="tarjeta" element={<CreditCardPage />} />
          <Route path="deudas" element={<DebtsPage />} />
          <Route path="reportes" element={<ReportsPage />} />
          <Route path="configuracion" element={<SettingsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </PeriodProvider>
  )
}

export default function App() {
  if (!supabaseConfig.isConfigured) return <SetupScreen />
  return <AuthenticatedApp />
}
