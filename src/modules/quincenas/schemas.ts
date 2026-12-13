import { z } from 'zod'
import { amountInputSchema, isoDateSchema, optionalTextSchema } from '@/lib/validation'
import { parseAmountOrZero } from '@/lib/money'

export const incomeScheduleFormSchema = z.object({
  name: z.string().trim().min(1, 'Escribe un nombre').max(100, 'Máximo 100 caracteres'),
  amount: amountInputSchema,
  dayRule: z.enum(['day_15', 'last_day']),
  categoryId: z.string().min(1, 'Selecciona una categoría'),
  accountId: z.string().min(1, 'Selecciona una cuenta'),
  isActive: z.boolean(),
  startDate: isoDateSchema,
  endDate: z.union([isoDateSchema, z.literal('')]).optional(),
})

export type IncomeScheduleFormValues = z.infer<typeof incomeScheduleFormSchema>

const amountOrZero = z
  .string()
  .refine((value) => parseAmountOrZero(value) !== null, 'Ingresa un monto válido')

export const periodPlanFormSchema = z.object({
  expectedIncome: amountOrZero,
  plannedSavings: amountOrZero,
  notes: optionalTextSchema(500),
})

export type PeriodPlanFormValues = z.infer<typeof periodPlanFormSchema>

export const budgetAllocationFormSchema = z.object({
  amount: amountOrZero,
})

export type BudgetAllocationFormValues = z.infer<typeof budgetAllocationFormSchema>
