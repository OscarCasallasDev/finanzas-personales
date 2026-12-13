import { centsFromNumeric } from '@/lib/money'
import type {
  AccountRow,
  BudgetRow,
  BudgetSettingsRow,
  CategoryRow,
  DebtPaymentRow,
  DebtRow,
  RecurringExpenseRow,
  SavingsContributionRow,
  SavingsGoalRow,
  TransactionRow,
} from '@/types/database'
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

export function toAccount(row: AccountRow): Account {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    initialBalanceCents: centsFromNumeric(row.initial_balance),
    initialBalanceDate: row.initial_balance_date,
    isActive: row.is_active,
    createdAt: row.created_at,
  }
}

export function toCategory(row: CategoryRow): Category {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    bucket: row.bucket,
    color: row.color,
    isDefault: row.is_default,
    isActive: row.is_active,
    systemKey: row.system_key,
  }
}

export function toTransaction(row: TransactionRow): Transaction {
  return {
    id: row.id,
    type: row.type,
    status: row.status,
    name: row.name,
    amountCents: centsFromNumeric(row.amount),
    date: row.date,
    accountId: row.account_id,
    transferAccountId: row.transfer_account_id,
    categoryId: row.category_id,
    expenseKind: row.expense_kind,
    description: row.description,
    recurringExpenseId: row.recurring_expense_id,
    createdAt: row.created_at,
  }
}

export function toRecurringExpense(row: RecurringExpenseRow): RecurringExpense {
  return {
    id: row.id,
    name: row.name,
    expectedAmountCents: centsFromNumeric(row.expected_amount),
    categoryId: row.category_id,
    accountId: row.account_id,
    frequency: row.frequency,
    dueDay: row.due_day,
    startDate: row.start_date,
    endDate: row.end_date,
    isActive: row.is_active,
    description: row.description,
  }
}

export function toBudget(row: BudgetRow): Budget {
  return {
    id: row.id,
    year: row.year,
    month: row.month,
    categoryId: row.category_id,
    amountCents: centsFromNumeric(row.amount),
  }
}

export function toBudgetSettings(row: BudgetSettingsRow): BudgetSettings {
  return {
    needsPct: Number(row.needs_pct),
    wantsPct: Number(row.wants_pct),
    savingsPct: Number(row.savings_pct),
  }
}

export function toSavingsGoal(row: SavingsGoalRow): SavingsGoal {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    targetAmountCents: centsFromNumeric(row.target_amount),
    targetDate: row.target_date,
    status: row.status,
    accountId: row.account_id,
    createdAt: row.created_at,
  }
}

export function toSavingsContribution(row: SavingsContributionRow): SavingsContribution {
  return {
    id: row.id,
    goalId: row.goal_id,
    amountCents: centsFromNumeric(row.amount),
    date: row.date,
    isTransfer: row.is_transfer,
    accountId: row.account_id,
    transactionId: row.transaction_id,
    note: row.note,
    createdAt: row.created_at,
  }
}

export function toDebt(row: DebtRow): Debt {
  return {
    id: row.id,
    name: row.name,
    creditor: row.creditor,
    initialAmountCents: centsFromNumeric(row.initial_amount),
    date: row.date,
    dueDate: row.due_date,
    installmentCount: row.installment_count,
    installmentAmountCents:
      row.installment_amount === null ? null : centsFromNumeric(row.installment_amount),
    description: row.description,
    createdAt: row.created_at,
  }
}

export function toDebtPayment(row: DebtPaymentRow): DebtPayment {
  return {
    id: row.id,
    debtId: row.debt_id,
    amountCents: centsFromNumeric(row.amount),
    date: row.date,
    accountId: row.account_id,
    transactionId: row.transaction_id,
    note: row.note,
    createdAt: row.created_at,
  }
}
