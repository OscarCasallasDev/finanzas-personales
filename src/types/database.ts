// Tipos generados a mano para el esquema de supabase/migrations.
// Mantener sincronizados al agregar columnas o RPC.

export type AccountType = 'cash' | 'nequi' | 'daviplata' | 'bank' | 'savings' | 'other'
export type CategoryKind = 'income' | 'expense'
export type BudgetBucket = 'needs' | 'wants' | 'savings'
export type TransactionType = 'income' | 'expense' | 'transfer'
export type TransactionStatus = 'pending' | 'settled'
export type ExpenseKind = 'fixed' | 'variable' | 'debt'
export type RecurrenceFrequency = 'weekly' | 'biweekly' | 'monthly' | 'yearly'
export type GoalStatus = 'active' | 'completed' | 'cancelled'
export type PayPeriod = 'mid' | 'end'
export type IncomeDayRule = 'day_15' | 'last_day'
export type DebtPriority = 'low' | 'normal' | 'high' | 'urgent'
export type ReserveKind = 'card' | 'debt' | 'other'

export type ProfileRow = {
  id: string
  display_name: string | null
  currency: string
  timezone: string
  phase2_seeded_at: string | null
  phase4_seeded_at: string | null
  created_at: string
}

export type BudgetSettingsRow = {
  user_id: string
  needs_pct: number
  wants_pct: number
  savings_pct: number
  created_at: string
  updated_at: string
}

export type AccountRow = {
  id: string
  user_id: string
  name: string
  type: AccountType
  initial_balance: number
  initial_balance_date: string
  is_active: boolean
  created_at: string
  updated_at: string
}

export type AccountInsert = {
  id?: string
  user_id?: string
  name: string
  type?: AccountType
  initial_balance?: number | string
  initial_balance_date?: string
  is_active?: boolean
}

export type CategoryRow = {
  id: string
  user_id: string
  name: string
  kind: CategoryKind
  bucket: BudgetBucket | null
  color: string
  is_default: boolean
  is_active: boolean
  system_key: string | null
  created_at: string
  updated_at: string
}

export type CategoryInsert = {
  id?: string
  user_id?: string
  name: string
  kind: CategoryKind
  bucket?: BudgetBucket | null
  color?: string
  is_default?: boolean
  is_active?: boolean
  system_key?: string | null
}

export type RecurringExpenseRow = {
  id: string
  user_id: string
  name: string
  expected_amount: number
  category_id: string
  account_id: string
  frequency: RecurrenceFrequency
  due_day: number
  start_date: string
  end_date: string | null
  is_active: boolean
  description: string | null
  pay_period: PayPeriod
  created_at: string
  updated_at: string
}

export type RecurringExpenseInsert = {
  user_id?: string
  name: string
  expected_amount: number | string
  category_id: string
  account_id: string
  frequency?: RecurrenceFrequency
  due_day?: number
  start_date?: string
  end_date?: string | null
  is_active?: boolean
  description?: string | null
  pay_period?: PayPeriod
}

export type TransactionRow = {
  id: string
  user_id: string
  type: TransactionType
  status: TransactionStatus
  name: string
  amount: number
  date: string
  account_id: string
  transfer_account_id: string | null
  category_id: string | null
  expense_kind: ExpenseKind | null
  description: string | null
  recurring_expense_id: string | null
  recurrence_key: string | null
  pay_period: PayPeriod | null
  period_month: string | null
  due_date: string | null
  expected_amount: number | null
  paid_date: string | null
  is_loan_income: boolean
  created_at: string
  updated_at: string
}

export type TransactionInsert = {
  user_id?: string
  type: TransactionType
  status?: TransactionStatus
  name: string
  amount: number | string
  date?: string
  account_id: string
  transfer_account_id?: string | null
  category_id?: string | null
  expense_kind?: ExpenseKind | null
  description?: string | null
  recurring_expense_id?: string | null
  recurrence_key?: string | null
  pay_period?: PayPeriod | null
  period_month?: string | null
  due_date?: string | null
  expected_amount?: number | string | null
  paid_date?: string | null
  is_loan_income?: boolean
}

export type BudgetRow = {
  id: string
  user_id: string
  year: number
  month: number
  category_id: string
  amount: number
  created_at: string
  updated_at: string
}

export type BudgetInsert = {
  user_id?: string
  year: number
  month: number
  category_id: string
  amount: number | string
}

export type SavingsGoalRow = {
  id: string
  user_id: string
  name: string
  description: string | null
  target_amount: number
  target_date: string | null
  status: GoalStatus
  account_id: string | null
  created_at: string
  updated_at: string
}

export type SavingsGoalInsert = {
  user_id?: string
  name: string
  description?: string | null
  target_amount: number | string
  target_date?: string | null
  status?: GoalStatus
  account_id?: string | null
}

export type SavingsContributionRow = {
  id: string
  user_id: string
  goal_id: string
  amount: number
  date: string
  is_transfer: boolean
  account_id: string | null
  transaction_id: string | null
  note: string | null
  created_at: string
}

export type SavingsContributionInsert = {
  user_id?: string
  goal_id: string
  amount: number | string
  date?: string
  is_transfer?: boolean
  account_id?: string | null
  transaction_id?: string | null
  note?: string | null
}

export type DebtRow = {
  id: string
  user_id: string
  name: string
  creditor: string | null
  initial_amount: number
  date: string
  due_date: string | null
  installment_count: number | null
  installment_amount: number | null
  description: string | null
  priority: DebtPriority
  created_at: string
  updated_at: string
}

export type DebtInsert = {
  user_id?: string
  name: string
  creditor?: string | null
  initial_amount: number | string
  date?: string
  due_date?: string | null
  installment_count?: number | null
  installment_amount?: number | string | null
  description?: string | null
  priority?: DebtPriority
}

export type DebtPaymentRow = {
  id: string
  user_id: string
  debt_id: string
  amount: number
  date: string
  account_id: string
  transaction_id: string
  note: string | null
  created_at: string
}

export type IncomeScheduleRow = {
  id: string
  user_id: string
  name: string
  amount: number
  day_rule: IncomeDayRule
  category_id: string
  account_id: string
  is_active: boolean
  start_date: string
  end_date: string | null
  created_at: string
  updated_at: string
}

export type IncomeScheduleInsert = {
  user_id?: string
  name: string
  amount: number | string
  day_rule: IncomeDayRule
  category_id: string
  account_id: string
  is_active?: boolean
  start_date?: string
  end_date?: string | null
}

export type PayPeriodPlanRow = {
  id: string
  user_id: string
  period_month: string
  period: PayPeriod
  expected_income_override: number | null
  planned_savings: number
  notes: string | null
  created_at: string
  updated_at: string
}

export type PayPeriodPlanInsert = {
  user_id?: string
  period_month: string
  period: PayPeriod
  expected_income_override?: number | string | null
  planned_savings?: number | string
  notes?: string | null
}

export type BudgetAllocationRow = {
  id: string
  user_id: string
  budget_id: string
  period: PayPeriod
  amount: number
  created_at: string
  updated_at: string
}

export type BudgetAllocationInsert = {
  user_id?: string
  budget_id: string
  period: PayPeriod
  amount: number | string
}

export type CreditCardRow = {
  id: string
  user_id: string
  name: string
  issuer: string
  brand: string
  last_four: string | null
  statement_day: number
  payment_due_day: number | null
  statement_confirmed: boolean
  payment_due_confirmed: boolean
  previous_statement_date: string | null
  previous_payment_due_date: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export type CreditCardInsert = {
  user_id?: string
  name: string
  issuer?: string
  brand?: string
  last_four?: string | null
  statement_day: number
  payment_due_day?: number | null
  statement_confirmed?: boolean
  payment_due_confirmed?: boolean
  previous_statement_date?: string | null
  previous_payment_due_date?: string | null
  is_active?: boolean
}

export type CardInterestRateRow = {
  id: string
  user_id: string
  card_id: string
  monthly_rate: number
  annual_effective_rate: number | null
  effective_from: string
  source: string | null
  is_confirmed: boolean
  created_at: string
}

export type CardInterestRateInsert = {
  user_id?: string
  card_id: string
  monthly_rate: number | string
  annual_effective_rate?: number | string | null
  effective_from: string
  source?: string | null
  is_confirmed?: boolean
}

export type CardPurchaseRow = {
  id: string
  user_id: string
  card_id: string
  name: string
  capital: number
  installments: number
  purchase_date: string | null
  first_statement_date: string | null
  bank_installment_amount: number | null
  interest_rate_id: string | null
  notes: string | null
  is_cancelled: boolean
  created_at: string
  updated_at: string
}

export type CardPurchaseInsert = {
  user_id?: string
  card_id: string
  name: string
  capital: number | string
  installments: number
  purchase_date?: string | null
  first_statement_date?: string | null
  bank_installment_amount?: number | string | null
  interest_rate_id?: string | null
  notes?: string | null
  is_cancelled?: boolean
}

export type CardInstallmentActualRow = {
  id: string
  user_id: string
  purchase_id: string
  installment_number: number
  statement_date: string | null
  due_date: string | null
  principal: number
  interest: number
  total: number
  paid_date: string | null
  note: string | null
  created_at: string
  updated_at: string
}

export type CardInstallmentActualInsert = {
  user_id?: string
  purchase_id: string
  installment_number: number
  statement_date?: string | null
  due_date?: string | null
  principal: number | string
  interest: number | string
  total: number | string
  paid_date?: string | null
  note?: string | null
}

export type CardPaymentRow = {
  id: string
  user_id: string
  card_id: string
  amount: number
  principal_amount: number
  interest_amount: number
  date: string
  account_id: string
  transaction_id: string
  note: string | null
  created_at: string
}

export type RecurringExpensePriceHistoryRow = {
  id: string
  user_id: string
  recurring_expense_id: string
  previous_amount: number | null
  new_amount: number
  changed_at: string
}

export type ReserveTargetRow = {
  id: string
  user_id: string
  name: string
  target_amount: number
  due_date: string | null
  kind: ReserveKind
  linked_id: string | null
  notes: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export type ReserveTargetInsert = {
  user_id?: string
  name: string
  target_amount: number | string
  due_date?: string | null
  kind?: ReserveKind
  linked_id?: string | null
  notes?: string | null
  is_active?: boolean
}

export type ReserveAllocationRow = {
  id: string
  user_id: string
  target_id: string
  period_month: string
  period: PayPeriod
  amount: number
  created_at: string
  updated_at: string
}

export type ReserveAllocationInsert = {
  user_id?: string
  target_id: string
  period_month: string
  period: PayPeriod
  amount: number | string
}

type EmptyRelationships = []

type CreateTransferArgs = {
  p_from_account: string
  p_to_account: string
  p_amount: number | string
  p_date?: string
  p_name?: string | null
  p_description?: string | null
}

type RegisterDebtPaymentArgs = {
  p_debt_id: string
  p_amount: number | string
  p_date?: string
  p_account_id: string
  p_note?: string | null
}

type RegisterSavingsContributionArgs = {
  p_goal_id: string
  p_amount: number | string
  p_date?: string
  p_account_id?: string | null
  p_note?: string | null
}

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow
        Insert: { id: string; display_name?: string | null }
        Update: {
          display_name?: string | null
          currency?: string
          timezone?: string
        }
        Relationships: EmptyRelationships
      }
      budget_settings: {
        Row: BudgetSettingsRow
        Insert: {
          user_id?: string
          needs_pct?: number
          wants_pct?: number
          savings_pct?: number
        }
        Update: { needs_pct?: number; wants_pct?: number; savings_pct?: number }
        Relationships: EmptyRelationships
      }
      accounts: {
        Row: AccountRow
        Insert: AccountInsert
        Update: Partial<AccountInsert>
        Relationships: EmptyRelationships
      }
      categories: {
        Row: CategoryRow
        Insert: CategoryInsert
        Update: Partial<CategoryInsert>
        Relationships: EmptyRelationships
      }
      recurring_expenses: {
        Row: RecurringExpenseRow
        Insert: RecurringExpenseInsert
        Update: Partial<RecurringExpenseInsert>
        Relationships: EmptyRelationships
      }
      transactions: {
        Row: TransactionRow
        Insert: TransactionInsert
        Update: Partial<TransactionInsert>
        Relationships: EmptyRelationships
      }
      budgets: {
        Row: BudgetRow
        Insert: BudgetInsert
        Update: Partial<BudgetInsert>
        Relationships: EmptyRelationships
      }
      savings_goals: {
        Row: SavingsGoalRow
        Insert: SavingsGoalInsert
        Update: Partial<SavingsGoalInsert>
        Relationships: EmptyRelationships
      }
      savings_contributions: {
        Row: SavingsContributionRow
        Insert: SavingsContributionInsert
        Update: Partial<SavingsContributionInsert>
        Relationships: EmptyRelationships
      }
      debts: {
        Row: DebtRow
        Insert: DebtInsert
        Update: Partial<DebtInsert>
        Relationships: EmptyRelationships
      }
      debt_payments: {
        Row: DebtPaymentRow
        Insert: {
          user_id?: string
          debt_id: string
          amount: number | string
          date?: string
          account_id: string
          transaction_id: string
          note?: string | null
        }
        Update: { note?: string | null }
        Relationships: EmptyRelationships
      }
      income_schedules: {
        Row: IncomeScheduleRow
        Insert: IncomeScheduleInsert
        Update: Partial<IncomeScheduleInsert>
        Relationships: EmptyRelationships
      }
      pay_period_plans: {
        Row: PayPeriodPlanRow
        Insert: PayPeriodPlanInsert
        Update: Partial<PayPeriodPlanInsert>
        Relationships: EmptyRelationships
      }
      budget_allocations: {
        Row: BudgetAllocationRow
        Insert: BudgetAllocationInsert
        Update: Partial<BudgetAllocationInsert>
        Relationships: EmptyRelationships
      }
      credit_cards: {
        Row: CreditCardRow
        Insert: CreditCardInsert
        Update: Partial<CreditCardInsert>
        Relationships: EmptyRelationships
      }
      card_interest_rates: {
        Row: CardInterestRateRow
        Insert: CardInterestRateInsert
        Update: Partial<CardInterestRateInsert>
        Relationships: EmptyRelationships
      }
      card_purchases: {
        Row: CardPurchaseRow
        Insert: CardPurchaseInsert
        Update: Partial<CardPurchaseInsert>
        Relationships: EmptyRelationships
      }
      card_installment_actuals: {
        Row: CardInstallmentActualRow
        Insert: CardInstallmentActualInsert
        Update: Partial<CardInstallmentActualInsert>
        Relationships: EmptyRelationships
      }
      card_payments: {
        Row: CardPaymentRow
        Insert: {
          user_id?: string
          card_id: string
          amount: number | string
          principal_amount: number | string
          interest_amount?: number | string
          date?: string
          account_id: string
          transaction_id: string
          note?: string | null
        }
        Update: { note?: string | null }
        Relationships: EmptyRelationships
      }
      recurring_expense_price_history: {
        Row: RecurringExpensePriceHistoryRow
        Insert: {
          user_id?: string
          recurring_expense_id: string
          previous_amount?: number | string | null
          new_amount: number | string
        }
        Update: { note?: never }
        Relationships: EmptyRelationships
      }
      reserve_targets: {
        Row: ReserveTargetRow
        Insert: ReserveTargetInsert
        Update: Partial<ReserveTargetInsert>
        Relationships: EmptyRelationships
      }
      reserve_allocations: {
        Row: ReserveAllocationRow
        Insert: ReserveAllocationInsert
        Update: Partial<ReserveAllocationInsert>
        Relationships: EmptyRelationships
      }
    }
    Views: Record<string, never>
    Functions: {
      create_transfer: { Args: CreateTransferArgs; Returns: string }
      register_debt_payment: { Args: RegisterDebtPaymentArgs; Returns: string }
      delete_debt_payment: { Args: { p_payment_id: string }; Returns: undefined }
      register_savings_contribution: { Args: RegisterSavingsContributionArgs; Returns: string }
      delete_savings_contribution: { Args: { p_contribution_id: string }; Returns: undefined }
      delete_savings_goal: { Args: { p_goal_id: string }; Returns: undefined }
      delete_debt: { Args: { p_debt_id: string }; Returns: undefined }
      generate_recurring_expenses: {
        Args: { p_year: number; p_month: number }
        Returns: number
      }
      register_card_payment: {
        Args: {
          p_card_id: string
          p_amount: number | string
          p_interest?: number | string
          p_date?: string
          p_account_id: string
          p_note?: string | null
        }
        Returns: string
      }
      delete_card_payment: {
        Args: { p_payment_id: string }
        Returns: undefined
      }
      seed_phase2_data: {
        Args: Record<string, never>
        Returns: number
      }
      register_loan_income: {
        Args: {
          p_amount: number | string
          p_date?: string | null
          p_name?: string | null
          p_account_id: string
          p_origin: string
        }
        Returns: string
      }
      delete_category_safely: {
        Args: { p_category_id: string; p_replacement_id?: string | null }
        Returns: undefined
      }
      bootstrap_phase4_data: {
        Args: Record<string, never>
        Returns: number
      }
      ensure_phase4_month: {
        Args: { p_year: number; p_month: number }
        Returns: number
      }
    }
    Enums: {
      account_type: AccountType
      category_kind: CategoryKind
      budget_bucket: BudgetBucket
      transaction_type: TransactionType
      transaction_status: TransactionStatus
      expense_kind: ExpenseKind
      recurrence_frequency: RecurrenceFrequency
      goal_status: GoalStatus
      pay_period: PayPeriod
      income_day_rule: IncomeDayRule
      debt_priority: DebtPriority
      reserve_kind: ReserveKind
    }
    CompositeTypes: Record<string, never>
  }
}
