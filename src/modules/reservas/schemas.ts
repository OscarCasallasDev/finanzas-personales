import { z } from 'zod'
import { parseAmountOrZero } from '@/lib/money'
import { amountInputSchema, isoDateSchema, nameSchema, optionalDateSchema, optionalTextSchema } from '@/lib/validation'

export const reserveTargetFormSchema = z
  .object({
    name: nameSchema,
    targetAmount: amountInputSchema,
    dueDate: optionalDateSchema,
    kind: z.enum(['card', 'debt', 'other']),
    cardId: z.string().optional(),
    notes: optionalTextSchema(300),
  })
  .superRefine((values, context) => {
    if (values.kind === 'card' && !values.cardId) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Selecciona la tarjeta',
        path: ['cardId'],
      })
    }
  })

export type ReserveTargetFormValues = z.infer<typeof reserveTargetFormSchema>

export const reserveAllocationFormSchema = z.object({
  periodKey: z.string().min(1, 'Selecciona una quincena'),
  amount: z
    .string()
    .refine((value) => parseAmountOrZero(value) !== null, 'Ingresa un monto válido'),
})

export type ReserveAllocationFormValues = z.infer<typeof reserveAllocationFormSchema>

export const reservePeriodKeysSchema = z.object({
  periodMonth: isoDateSchema,
})
