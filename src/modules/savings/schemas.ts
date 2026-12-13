import { z } from 'zod'
import {
  amountInputSchema,
  isoDateSchema,
  nameSchema,
  optionalDateSchema,
  optionalTextSchema,
} from '@/lib/validation'

export const savingsGoalFormSchema = z.object({
  name: nameSchema,
  description: optionalTextSchema(400),
  targetAmount: amountInputSchema,
  targetDate: optionalDateSchema,
  accountId: z.string(),
  status: z.enum(['active', 'completed', 'cancelled']),
})

export type SavingsGoalFormValues = z.infer<typeof savingsGoalFormSchema>

export const contributionFormSchema = z.object({
  amount: amountInputSchema,
  date: isoDateSchema,
  accountId: z.string(),
  note: optionalTextSchema(300),
})

export type ContributionFormValues = z.infer<typeof contributionFormSchema>
