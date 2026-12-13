import { Route, Routes } from 'react-router-dom'
import { useSession } from '@/hooks/use-session'
import { PeriodProvider } from '@/hooks/use-period'
import { supabaseConfig } from '@/lib/env'
import { toErrorMessage } from '@/lib/utils'
import { AppShell } from '@/components/layout/app-shell'
import { AccountsPage } from '@/modules/accounts/pages/accounts-page'
import { BudgetsPage } from '@/modules/budgets/pages/budgets-page'
import { DashboardPage } from '@/modules/dashboard/pages/dashboard-page'
import { DebtsPage } from '@/modules/debts/pages/debts-page'
import { ExpensesPage } from '@/modules/expenses/pages/expenses-page'
import { IncomesPage } from '@/modules/incomes/pages/incomes-page'
import { ReportsPage } from '@/modules/reports/pages/reports-page'
import { SavingsPage } from '@/modules/savings/pages/savings-page'
import { SettingsPage } from '@/modules/settings/pages/settings-page'
import { NotFoundPage } from './not-found'
import { SetupScreen } from './setup-screen'
import { FatalErrorScreen, SplashScreen } from './splash'

function AuthenticatedApp() {
  const session = useSession()

  if (session.isPending) return <SplashScreen />

  if (session.isError) {
    return (
      <FatalErrorScreen
        message={toErrorMessage(session.error)}
        onRetry={() => void session.refetch()}
      />
    )
  }

  return (
    <PeriodProvider>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<DashboardPage />} />
          <Route path="ingresos" element={<IncomesPage />} />
          <Route path="gastos" element={<ExpensesPage />} />
          <Route path="cuentas" element={<AccountsPage />} />
          <Route path="presupuestos" element={<BudgetsPage />} />
          <Route path="ahorros" element={<SavingsPage />} />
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
