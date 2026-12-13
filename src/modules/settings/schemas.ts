import { z } from 'zod'

export const categoryFormSchema = z
  .object({
    name: z.string().trim().min(1, 'Escribe un nombre').max(60, 'Máximo 60 caracteres'),
    kind: z.enum(['income', 'expense']),
    bucket: z.enum(['needs', 'wants']).nullable().optional(),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Selecciona un color válido'),
  })
  .refine((values) => values.kind === 'income' || Boolean(values.bucket), {
    message: 'Selecciona una clasificación',
    path: ['bucket'],
  })

export type CategoryFormValues = z.infer<typeof categoryFormSchema>
