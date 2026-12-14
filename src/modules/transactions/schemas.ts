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

export const quickExpenseSchema = z.object({
  name: nameSchema,
  amount: amountInputSchema,
  date: isoDateSchema,
  categoryId: z.string().min(1, 'Selecciona una categoría'),
  accountId: z.string().min(1, 'Selecciona una cuenta'),
})

export type QuickExpenseFormValues = z.infer<typeof quickExpenseSchema>

export const quickIncomeSchema = z
  .object({
    name: nameSchema,
    amount: amountInputSchema,
    date: isoDateSchema,
    accountId: z.string().min(1, 'Selecciona una cuenta'),
    incomeKind: z.enum(['salary', 'other']),
    origin: z.string().max(160).optional(),
    isLoan: z.boolean(),
  })
  .superRefine((values, context) => {
    if (values.incomeKind === 'other' && !values.origin?.trim()) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Indica de dónde viene este dinero',
        path: ['origin'],
      })
    }
  })

export type QuickIncomeFormValues = z.infer<typeof quickIncomeSchema>
