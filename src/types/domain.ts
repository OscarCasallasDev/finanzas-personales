import type {
  AccountType,
  BudgetBucket,
  CategoryKind,
  DebtPriority,
  ExpenseKind,
  GoalStatus,
  IncomeDayRule,
  PayPeriod,
  RecurrenceFrequency,
  ReserveKind,
  TransactionStatus,
  TransactionType,
} from '@/types/database'

export type {
  AccountType,
  BudgetBucket,
  CategoryKind,
  DebtPriority,
  ExpenseKind,
  GoalStatus,
  IncomeDayRule,
  PayPeriod,
  RecurrenceFrequency,
  ReserveKind,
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
  payPeriod: PayPeriod | null
  periodMonth: ISODate | null
  dueDate: ISODate | null
  expectedAmountCents: number | null
  paidDate: ISODate | null
  isLoanIncome: boolean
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
  payPeriod: PayPeriod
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
  priority: DebtPriority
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

export type IncomeSchedule = {
  id: string
  name: string
  amountCents: number
  dayRule: IncomeDayRule
  categoryId: string
  accountId: string
  isActive: boolean
  startDate: ISODate
  endDate: ISODate | null
}

export type PayPeriodPlan = {
  id: string
  periodMonth: ISODate
  period: PayPeriod
  expectedIncomeOverrideCents: number | null
  plannedSavingsCents: number
  notes: string | null
}

export type BudgetAllocation = {
  id: string
  budgetId: string
  period: PayPeriod
  amountCents: number
}

export type CreditCard = {
  id: string
  name: string
  issuer: string
  brand: string
  lastFour: string | null
  statementDay: number
  paymentDueDay: number | null
  statementConfirmed: boolean
  paymentDueConfirmed: boolean
  previousStatementDate: ISODate | null
  previousPaymentDueDate: ISODate | null
  isActive: boolean
  createdAt: string
}

export type CardInterestRate = {
  id: string
  cardId: string
  monthlyRate: number
  annualEffectiveRate: number | null
  effectiveFrom: ISODate
  source: string | null
  isConfirmed: boolean
}

export type CardPurchase = {
  id: string
  cardId: string
  name: string
  capitalCents: number
  installments: number
  purchaseDate: ISODate | null
  firstStatementDate: ISODate | null
  bankInstallmentAmountCents: number | null
  interestRateId: string | null
  notes: string | null
  isCancelled: boolean
}

export type CardInstallmentActual = {
  id: string
  purchaseId: string
  installmentNumber: number
  statementDate: ISODate | null
  dueDate: ISODate | null
  principalCents: number
  interestCents: number
  totalCents: number
  paidDate: ISODate | null
  note: string | null
}

export type CardPayment = {
  id: string
  cardId: string
  amountCents: number
  principalCents: number
  interestCents: number
  date: ISODate
  accountId: string
  transactionId: string
  note: string | null
  createdAt: string
}

export type RecurringExpensePriceChange = {
  id: string
  recurringExpenseId: string
  previousAmountCents: number | null
  newAmountCents: number
  changedAt: string
}

export type ReserveTarget = {
  id: string
  name: string
  targetAmountCents: number
  dueDate: ISODate | null
  kind: ReserveKind
  linkedId: string | null
  notes: string | null
  isActive: boolean
}

export type ReserveAllocation = {
  id: string
  targetId: string
  periodMonth: ISODate
  period: PayPeriod
  amountCents: number
}

export type ReserveProgress = {
  target: ReserveTarget
  reservedCents: number
  remainingCents: number
  progressPct: number
  allocations: ReserveAllocation[]
}

export type GlobalAvailability = {
  realBalanceCents: number
  pendingObligationsCents: number
  savingsCents: number
  reserveTargetsCents: number
  cardFallbackCents: number
  reservedCents: number
  availableCents: number
}

export type PayPeriodRef = {
  year: number
  /** Mes ancla: el mes del pago (día 15 o último día). */
  month: number
  period: PayPeriod
}

export type ObligationState = 'pending' | 'due_soon' | 'overdue' | 'paid'

export type PayPeriodSummary = {
  ref: PayPeriodRef
  expectedIncomeCents: number
  incomeReceivedCents: number
  loanIncomeCents: number
  totalReceivedCents: number
  pendingIncomeCents: number
  expensePaidCents: number
  pendingObligationsCents: number
  reserveAllocationsCents: number
  savingsCents: number
  plannedSavingsCents: number
  cardReserveCents: number
  debtsDueCents: number
  committedCents: number
  reservedCents: number
  availableCents: number
  expectedAvailableCents: number
  savingsRatePct: number
  transactionCount: number
}

export type PeriodBudgetRow = {
  budgetId: string
  categoryId: string
  categoryName: string
  color: string
  monthlyBudgetCents: number
  allocatedCents: number
  spentCents: number
  remainingCents: number
  usedPct: number
  level: AlertLevel
}

export type CardScheduleRow = {
  purchaseId: string
  purchaseName: string
  installmentNumber: number
  statementDate: ISODate | null
  dueDate: ISODate | null
  projectedPaymentCents: number
  projectedInterestCents: number
  projectedPrincipalCents: number
  balanceCents: number
  actualTotalCents: number | null
  actualInterestCents: number | null
  actualPrincipalCents: number | null
  isPaid: boolean
}

export type CardCycleProjection = {
  cycle: number
  estimatedTotalCents: number
  estimatedInterestCents: number
  estimatedPrincipalCents: number
  actualTotalCents: number
  dueDate: ISODate | null
  isFullyActual: boolean
}

export type CardSummary = {
  totalCapitalCents: number
  paidPrincipalCents: number
  outstandingCents: number
  estimatedInterestRemainingCents: number
  nextCycle: number | null
  nextAmountCents: number
  nextDueDate: ISODate | null
  progressPct: number
}

export type CardScenarioStrategy = 'base' | 'extra' | 'target' | 'distribute'

export type CardScenario = {
  strategy: CardScenarioStrategy
  label: string
  months: number
  firstMonthOutflowCents: number
  totalPaidCents: number
  totalInterestCents: number
  savingsVsBaseCents: number
  averageMonthlyCents: number
  completed: boolean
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
  loanIncomeCents: number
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
