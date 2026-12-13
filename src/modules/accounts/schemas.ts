import { z } from 'zod'
import { parseAmountOrZero } from '@/lib/money'
import { isoDateSchema } from '@/lib/validation'

export const accountFormSchema = z.object({
  name: z.string().trim().min(1, 'Escribe un nombre').max(80, 'Máximo 80 caracteres'),
  type: z.enum(['cash', 'nequi', 'daviplata', 'bank', 'savings', 'other']),
  initialBalance: z
    .string()
    .refine((value) => parseAmountOrZero(value) !== null, 'Ingresa un monto válido (0 o mayor)'),
  initialBalanceDate: isoDateSchema,
})

export type AccountFormValues = z.infer<typeof accountFormSchema>
