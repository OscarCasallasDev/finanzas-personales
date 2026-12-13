import type {
  AccountType,
  BudgetBucket,
  CategoryKind,
  ExpenseKind,
  GoalStatus,
  RecurrenceFrequency,
  TransactionStatus,
  TransactionType,
} from '@/types/database'

export type {
  AccountType,
  BudgetBucket,
  CategoryKind,
  ExpenseKind,
  GoalStatus,
  RecurrenceFrequency,
  TransactionStatus,
  TransactionType,
} from '@/types/database'

export type ISODate = string

export type Period = {
  year: number
  /** 1 = enero … 12 = diciembre */
  month: number
}

export type ParsedPeriod = Period | null

export type Account = {
  id: string
  name: string
  type: AccountType
  initialBalanceCents: number
  initialBalanceDate: ISODate
  isActive: boolean
  createdAt: string
}

export type Category = {
  id: string
  name: string
  kind: CategoryKind
  bucket: BudgetBucket | null
  color: string
  isDefault: boolean
  isActive: boolean
  systemKey: string | null
}

export type Transaction = {
  id: string
  type: TransactionType
  status: TransactionStatus
  name: string
  amountCents: number
  date: ISODate
  accountId: string
  transferAccountId: string | null
  categoryId: string | null
  expenseKind: ExpenseKind | null
  description: string | null
  recurringExpenseId: string | null
  createdAt: string
}

export type RecurringExpense = {
  id: string
  name: string
  expectedAmountCents: number
  categoryId: string
  accountId: string
  frequency: RecurrenceFrequency
  dueDay: number
  startDate: ISODate
  endDate: ISODate | null
  isActive: boolean
  description: string | null
}

export type Budget = {
  id: string
  year: number
  month: number
  categoryId: string
  amountCents: number
}

export type BudgetSettings = {
  needsPct: number
  wantsPct: number
  savingsPct: number
}

export type SavingsGoal = {
  id: string
  name: string
  description: string | null
  targetAmountCents: number
  targetDate: ISODate | null
  status: GoalStatus
  accountId: string | null
  createdAt: string
}

export type SavingsContribution = {
  id: string
  goalId: string
  amountCents: number
  date: ISODate
  isTransfer: boolean
  accountId: string | null
  transactionId: string | null
  note: string | null
  createdAt: string
}

export type Debt = {
  id: string
  name: string
  creditor: string | null
  initialAmountCents: number
  date: ISODate
  dueDate: ISODate | null
  installmentCount: number | null
  installmentAmountCents: number | null
  description: string | null
  createdAt: string
}

export type DebtPayment = {
  id: string
  debtId: string
  amountCents: number
  date: ISODate
  accountId: string
  transactionId: string
  note: string | null
  createdAt: string
}

export type AlertLevel = 'ok' | 'warning' | 'reached' | 'exceeded'

export type CategoryTotal = {
  categoryId: string | null
  name: string
  color: string
  amountCents: number
  sharePct: number
}

export type MonthPoint = {
  month: number
  label: string
  incomeCents: number
  expenseCents: number
  balanceCents: number
  savingsCents: number
}

export type BudgetProgress = {
  budgetId: string
  categoryId: string
  categoryName: string
  color: string
  budgetCents: number
  spentCents: number
  remainingCents: number
  usedPct: number
  level: AlertLevel
}

export type SavingsGoalProgress = {
  goal: SavingsGoal
  contributedCents: number
  transferredCents: number
  reservedCents: number
  remainingCents: number
  progressPct: number
  contributionCount: number
  lastContributionDate: ISODate | null
}

export type DebtProgress = {
  debt: Debt
  paidCents: number
  outstandingCents: number
  progressPct: number
  paymentCount: number
  lastPaymentDate: ISODate | null
  isPaid: boolean
}

export type ReferenceRow = {
  key: 'needs' | 'wants' | 'savings'
  label: string
  targetPct: number
  targetCents: number
  actualCents: number
  usedPct: number
  level: AlertLevel
}

export type PeriodSummary = {
  incomeCents: number
  pendingIncomeCents: number
  expenseCents: number
  pendingExpenseCents: number
  balanceCents: number
  savingsCents: number
  savingsRatePct: number
  transferCents: number
}

export type TransactionFilters = {
  type?: TransactionType
  status?: TransactionStatus
  categoryId?: string
  accountId?: string
  search?: string
  expenseKind?: ExpenseKind
}
