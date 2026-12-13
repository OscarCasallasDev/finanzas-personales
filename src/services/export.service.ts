import type {
  Account,
  Budget,
  BudgetSettings,
  Category,
  Debt,
  DebtPayment,
  RecurringExpense,
  SavingsContribution,
  SavingsGoal,
  Transaction,
} from '@/types/domain'
import { listAccounts } from './accounts.service'
import { getBudgetSettings, listAllBudgets } from './budgets.service'
import { listCategories } from './categories.service'
import { listDebtPayments, listDebts } from './debts.service'
import { listRecurringExpenses } from './recurring.service'
import { listSavingsContributions, listSavingsGoals } from './savings.service'
import { listTransactions } from './transactions.service'

export type BackupPayload = {
  app: 'finanzas-personales'
  schemaVersion: 1
  exportedAt: string
  accounts: Account[]
  categories: Category[]
  transactions: Transaction[]
  budgets: Budget[]
  budgetSettings: BudgetSettings
  recurringExpenses: RecurringExpense[]
  savingsGoals: SavingsGoal[]
  savingsContributions: SavingsContribution[]
  debts: Debt[]
  debtPayments: DebtPayment[]
}

/** Exporta toda la información financiera (sin credenciales ni secretos). */
export async function buildBackup(): Promise<BackupPayload> {
  const [
    accounts,
    categories,
    transactions,
    budgets,
    budgetSettings,
    recurringExpenses,
    savingsGoals,
    savingsContributions,
    debts,
    debtPayments,
  ] = await Promise.all([
    listAccounts(),
    listCategories(),
    listTransactions(),
    listAllBudgets(),
    getBudgetSettings(),
    listRecurringExpenses(),
    listSavingsGoals(),
    listSavingsContributions(),
    listDebts(),
    listDebtPayments(),
  ])

  return {
    app: 'finanzas-personales',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    accounts,
    categories,
    transactions,
    budgets,
    budgetSettings,
    recurringExpenses,
    savingsGoals,
    savingsContributions,
    debts,
    debtPayments,
  }
}
