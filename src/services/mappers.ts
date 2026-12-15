import { centsFromNumeric } from '@/lib/money'
import type {
  AccountRow,
  BudgetAllocationRow,
  BudgetRow,
  BudgetSettingsRow,
  CardInstallmentActualRow,
  CardInterestRateRow,
  CardPaymentRow,
  CardPurchaseRow,
  CategoryRow,
  CreditCardRow,
  DebtPaymentRow,
  DebtRow,
  IncomeScheduleRow,
  PayPeriodPlanRow,
  RecurringExpensePriceHistoryRow,
  RecurringExpenseRow,
  ReserveAllocationRow,
  ReserveTargetRow,
  SavingsContributionRow,
  SavingsGoalRow,
  TransactionRow,
} from '@/types/database'
import type {
  Account,
  Budget,
  BudgetAllocation,
  BudgetSettings,
  CardInstallmentActual,
  CardInterestRate,
  CardPayment,
  CardPurchase,
  Category,
  CreditCard,
  Debt,
  DebtPayment,
  IncomeSchedule,
  PayPeriodPlan,
  RecurringExpense,
  RecurringExpensePriceChange,
  ReserveAllocation,
  ReserveTarget,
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
    payPeriod: row.pay_period,
    periodMonth: row.period_month,
    dueDate: row.due_date,
    expectedAmountCents:
      row.expected_amount === null ? null : centsFromNumeric(row.expected_amount),
    paidDate: row.paid_date,
    isLoanIncome: Boolean(row.is_loan_income),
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
    payPeriod: row.pay_period,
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
    priority: row.priority,
    createdAt: row.created_at,
  }
}

export function toIncomeSchedule(row: IncomeScheduleRow): IncomeSchedule {
  return {
    id: row.id,
    name: row.name,
    amountCents: centsFromNumeric(row.amount),
    dayRule: row.day_rule,
    categoryId: row.category_id,
    accountId: row.account_id,
    isActive: row.is_active,
    startDate: row.start_date,
    endDate: row.end_date,
  }
}

export function toPayPeriodPlan(row: PayPeriodPlanRow): PayPeriodPlan {
  return {
    id: row.id,
    periodMonth: row.period_month,
    period: row.period,
    expectedIncomeOverrideCents:
      row.expected_income_override === null
        ? null
        : centsFromNumeric(row.expected_income_override),
    plannedSavingsCents: centsFromNumeric(row.planned_savings),
    notes: row.notes,
  }
}

export function toBudgetAllocation(row: BudgetAllocationRow): BudgetAllocation {
  return {
    id: row.id,
    budgetId: row.budget_id,
    period: row.period,
    amountCents: centsFromNumeric(row.amount),
  }
}

export function toCreditCard(row: CreditCardRow): CreditCard {
  return {
    id: row.id,
    name: row.name,
    issuer: row.issuer,
    brand: row.brand,
    lastFour: row.last_four,
    statementDay: row.statement_day,
    paymentDueDay: row.payment_due_day,
    statementConfirmed: row.statement_confirmed,
    paymentDueConfirmed: row.payment_due_confirmed,
    previousStatementDate: row.previous_statement_date ?? null,
    previousPaymentDueDate: row.previous_payment_due_date ?? null,
    isActive: row.is_active,
    createdAt: row.created_at,
  }
}

export function toCardInterestRate(row: CardInterestRateRow): CardInterestRate {
  return {
    id: row.id,
    cardId: row.card_id,
    monthlyRate: Number(row.monthly_rate),
    annualEffectiveRate:
      row.annual_effective_rate === null ? null : Number(row.annual_effective_rate),
    effectiveFrom: row.effective_from,
    source: row.source,
    isConfirmed: row.is_confirmed,
  }
}

export function toCardPurchase(row: CardPurchaseRow): CardPurchase {
  return {
    id: row.id,
    cardId: row.card_id,
    name: row.name,
    capitalCents: centsFromNumeric(row.capital),
    installments: row.installments,
    purchaseDate: row.purchase_date,
    firstStatementDate: row.first_statement_date,
    bankInstallmentAmountCents:
      row.bank_installment_amount === null
        ? null
        : centsFromNumeric(row.bank_installment_amount),
    interestRateId: row.interest_rate_id,
    notes: row.notes,
    isCancelled: row.is_cancelled,
  }
}

export function toCardInstallmentActual(row: CardInstallmentActualRow): CardInstallmentActual {
  return {
    id: row.id,
    purchaseId: row.purchase_id,
    installmentNumber: row.installment_number,
    statementDate: row.statement_date,
    dueDate: row.due_date,
    principalCents: centsFromNumeric(row.principal),
    interestCents: centsFromNumeric(row.interest),
    totalCents: centsFromNumeric(row.total),
    paidDate: row.paid_date,
    note: row.note,
  }
}

export function toCardPayment(row: CardPaymentRow): CardPayment {
  return {
    id: row.id,
    cardId: row.card_id,
    amountCents: centsFromNumeric(row.amount),
    principalCents: centsFromNumeric(row.principal_amount),
    interestCents: centsFromNumeric(row.interest_amount),
    date: row.date,
    accountId: row.account_id,
    transactionId: row.transaction_id,
    note: row.note,
    createdAt: row.created_at,
  }
}

export function toRecurringExpensePriceChange(
  row: RecurringExpensePriceHistoryRow,
): RecurringExpensePriceChange {
  return {
    id: row.id,
    recurringExpenseId: row.recurring_expense_id,
    previousAmountCents:
      row.previous_amount === null ? null : centsFromNumeric(row.previous_amount),
    newAmountCents: centsFromNumeric(row.new_amount),
    changedAt: row.changed_at,
  }
}

export function toReserveTarget(row: ReserveTargetRow): ReserveTarget {
  return {
    id: row.id,
    name: row.name,
    targetAmountCents: centsFromNumeric(row.target_amount),
    dueDate: row.due_date,
    kind: row.kind,
    linkedId: row.linked_id,
    notes: row.notes,
    isActive: row.is_active,
  }
}

export function toReserveAllocation(row: ReserveAllocationRow): ReserveAllocation {
  return {
    id: row.id,
    targetId: row.target_id,
    periodMonth: row.period_month,
    period: row.period,
    amountCents: centsFromNumeric(row.amount),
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
