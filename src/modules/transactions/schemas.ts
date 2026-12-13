import { z } from 'zod'
import { amountInputSchema, isoDateSchema, nameSchema, optionalTextSchema } from '@/lib/validation'

export const transactionFormSchema = z.object({
  name: nameSchema,
  amount: amountInputSchema,
  date: isoDateSchema,
  categoryId: z.string().min(1, 'Selecciona una categoría'),
  accountId: z.string().min(1, 'Selecciona una cuenta'),
  status: z.enum(['settled', 'pending']),
  expenseKind: z.enum(['variable', 'fixed']),
  payPeriod: z.enum(['mid', 'end']),
  description: optionalTextSchema(500),
})

export type TransactionFormValues = z.infer<typeof transactionFormSchema>

export const transferFormSchema = z
  .object({
    fromAccountId: z.string().min(1, 'Selecciona la cuenta de origen'),
    toAccountId: z.string().min(1, 'Selecciona la cuenta de destino'),
    amount: amountInputSchema,
    date: isoDateSchema,
    name: z.string().trim().max(120).optional(),
    description: optionalTextSchema(300),
  })
  .refine((values) => values.fromAccountId !== values.toAccountId, {
    message: 'Las cuentas deben ser diferentes',
    path: ['toAccountId'],
  })

export type TransferFormValues = z.infer<typeof transferFormSchema>
