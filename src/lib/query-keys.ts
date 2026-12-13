export const queryKeys = {
  session: ['session'] as const,
  accounts: ['accounts'] as const,
  categories: ['categories'] as const,
  transactions: ['transactions'] as const,
  budgets: (year: number) => ['budgets', year] as const,
  budgetSettings: ['budget-settings'] as const,
  recurringExpenses: ['recurring-expenses'] as const,
  savingsGoals: ['savings-goals'] as const,
  savingsContributions: ['savings-contributions'] as const,
  debts: ['debts'] as const,
  debtPayments: ['debt-payments'] as const,
} as const
