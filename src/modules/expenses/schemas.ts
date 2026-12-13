import { z } from 'zod'
import {
  amountInputSchema,
  isoDateSchema,
  nameSchema,
  optionalDateSchema,
  optionalTextSchema,
} from '@/lib/validation'

export const recurringExpenseSchema = z.object({
  name: nameSchema,
  expectedAmount: amountInputSchema,
  categoryId: z.string().min(1, 'Selecciona una categoría'),
  accountId: z.string().min(1, 'Selecciona una cuenta'),
  frequency: z.enum(['weekly', 'biweekly', 'monthly', 'yearly']),
  dueDay: z
    .string()
    .min(1, 'Selecciona un día')
    .refine((value) => {
      const day = Number(value)
      return Number.isInteger(day) && day >= 1 && day <= 31
    }, 'Día inválido'),
  payPeriod: z.enum(['mid', 'end']),
  startDate: isoDateSchema,
  endDate: optionalDateSchema,
  description: optionalTextSchema(300),
})

export type RecurringExpenseFormValues = z.infer<typeof recurringExpenseSchema>
