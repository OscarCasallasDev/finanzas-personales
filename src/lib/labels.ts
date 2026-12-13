import type { AccountType, DebtPriority, ExpenseKind, GoalStatus, RecurrenceFrequency, BudgetBucket } from '@/types/database'

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  cash: 'Efectivo',
  nequi: 'Nequi',
  daviplata: 'Daviplata',
  bank: 'Cuenta bancaria',
  savings: 'Ahorro',
  other: 'Otra',
}

export const FREQUENCY_LABELS: Record<RecurrenceFrequency, string> = {
  weekly: 'Semanal',
  biweekly: 'Quincenal',
  monthly: 'Mensual',
  yearly: 'Anual',
}

export const BUCKET_LABELS: Record<BudgetBucket, string> = {
  needs: 'Necesidades',
  wants: 'Deseos',
  savings: 'Ahorro',
}

export const GOAL_STATUS_LABELS: Record<GoalStatus, string> = {
  active: 'Activa',
  completed: 'Completada',
  cancelled: 'Cancelada',
}

export const EXPENSE_KIND_LABELS: Record<ExpenseKind, string> = {
  fixed: 'Fijo',
  variable: 'Variable',
  debt: 'Deuda',
}

export const DEBT_PRIORITY_LABELS: Record<DebtPriority, string> = {
  low: 'Baja',
  normal: 'Normal',
  high: 'Alta',
  urgent: 'Urgente',
}
