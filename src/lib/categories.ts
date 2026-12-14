import type { Category } from '@/types/domain'

export const SALARY_SYSTEM_KEY = 'salary'
export const OTHER_INCOME_SYSTEM_KEY = 'other_income'
export const LOAN_INCOME_SYSTEM_KEY = 'loan_income'

/** Categorías de ingreso visibles en formularios: solo Salario y Otros ingresos. */
export function getIncomeFormCategories(categories: readonly Category[]): Category[] {
  const active = categories.filter((category) => category.kind === 'income' && category.isActive)
  const salary =
    active.find((category) => category.systemKey === SALARY_SYSTEM_KEY) ??
    active.find((category) => category.name.trim().toLowerCase() === 'salario')
  const other =
    active.find((category) => category.systemKey === OTHER_INCOME_SYSTEM_KEY) ??
    active.find((category) => category.name.trim().toLowerCase() === 'otros ingresos')
  return [salary, other].filter((category): category is Category => Boolean(category))
}

export function findSalaryCategory(categories: readonly Category[]): Category | undefined {
  return getIncomeFormCategories(categories).find(
    (category) =>
      category.systemKey === SALARY_SYSTEM_KEY ||
      category.name.trim().toLowerCase() === 'salario',
  )
}

export function findOtherIncomeCategory(categories: readonly Category[]): Category | undefined {
  return getIncomeFormCategories(categories).find(
    (category) =>
      category.systemKey === OTHER_INCOME_SYSTEM_KEY ||
      category.name.trim().toLowerCase() === 'otros ingresos',
  )
}

export function isLoanIncomeCategory(category: Category | undefined): boolean {
  return category?.systemKey === LOAN_INCOME_SYSTEM_KEY
}

/** Categorías de ingreso fijas del sistema (no editables ni eliminables). */
export function isSystemIncomeCategory(category: Category): boolean {
  return [
    SALARY_SYSTEM_KEY,
    OTHER_INCOME_SYSTEM_KEY,
    LOAN_INCOME_SYSTEM_KEY,
  ].includes(category.systemKey ?? '')
}

/** Categorías de gasto que se pueden crear, editar, archivar o eliminar. */
export function isManageableExpenseCategory(category: Category): boolean {
  return category.kind === 'expense' && !category.systemKey
}

export function isProtectedExpenseCategory(category: Category): boolean {
  return category.kind === 'expense' && Boolean(category.systemKey)
}
