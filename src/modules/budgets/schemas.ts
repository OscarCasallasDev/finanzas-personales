import { z } from 'zod'
import { amountInputSchema } from '@/lib/validation'

export const budgetFormSchema = z.object({
  categoryId: z.string().min(1, 'Selecciona una categoría'),
  amount: amountInputSchema,
})

export type BudgetFormValues = z.infer<typeof budgetFormSchema>

const percentSchema = z.string().refine((value) => {
  const numeric = Number(value.replace(',', '.'))
  return Number.isFinite(numeric) && numeric >= 0 && numeric <= 100
}, 'Entre 0 y 100')

export const distributionSchema = z
  .object({
    needs: percentSchema,
    wants: percentSchema,
    savings: percentSchema,
  })
  .refine(
    (values) => {
      const total =
        Number(values.needs.replace(',', '.')) +
        Number(values.wants.replace(',', '.')) +
        Number(values.savings.replace(',', '.'))
      return Math.abs(total - 100) < 0.001
    },
    { message: 'Los porcentajes deben sumar 100%', path: ['needs'] },
  )

export type DistributionFormValues = z.infer<typeof distributionSchema>
