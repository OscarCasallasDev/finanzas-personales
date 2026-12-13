import { z } from 'zod'
import {
  amountInputSchema,
  isoDateSchema,
  nameSchema,
  optionalDateSchema,
  optionalTextSchema,
} from '@/lib/validation'
import { parseAmountInput } from '@/lib/money'

const optionalAmount = z.string().refine((value) => {
  if (!value.trim()) return true
  return parseAmountInput(value) !== null
}, 'Ingresa un monto válido mayor que cero')

const optionalInstallments = z.string().refine((value) => {
  if (!value.trim()) return true
  const numeric = Number(value)
  return Number.isInteger(numeric) && numeric >= 1 && numeric <= 240
}, 'Número de cuotas entre 1 y 240')

export const debtFormSchema = z
  .object({
    name: nameSchema,
    creditor: optionalTextSchema(120),
    initialAmount: amountInputSchema,
    date: isoDateSchema,
    dueDate: optionalDateSchema,
    installmentCount: optionalInstallments,
    installmentAmount: optionalAmount,
    priority: z.enum(['low', 'normal', 'high', 'urgent']),
    description: optionalTextSchema(500),
  })
  .refine(
    (values) =>
      !values.installmentAmount.trim() ||
      parseAmountInput(values.installmentAmount) !== null,
    { message: 'Valor de cuota inválido', path: ['installmentAmount'] },
  )

export type DebtFormValues = z.infer<typeof debtFormSchema>

export const debtPaymentFormSchema = z.object({
  amount: amountInputSchema,
  date: isoDateSchema,
  accountId: z.string().min(1, 'Selecciona la cuenta de pago'),
  note: optionalTextSchema(300),
})

export type DebtPaymentFormValues = z.infer<typeof debtPaymentFormSchema>
