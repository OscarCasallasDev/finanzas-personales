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

export type ProfileRow = {
  id: string
  display_name: string | null
  currency: string
  timezone: string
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
        Update: { display_name?: string | null; currency?: string; timezone?: string }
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
    }
    CompositeTypes: Record<string, never>
  }
}
