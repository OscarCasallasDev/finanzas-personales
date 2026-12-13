import { z } from 'zod'
import { parseAmountInput } from './money'

export const amountInputSchema = z
  .string()
  .min(1, 'Ingresa un valor')
  .refine((value) => {
    const cents = parseAmountInput(value)
    return cents !== null && cents > 0
  }, 'Ingresa un monto mayor que cero')

export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Selecciona una fecha válida')

export const optionalDateSchema = z
  .union([isoDateSchema, z.literal('')])
  .optional()
  .transform((value) => (value ? value : null))

export const optionalTextSchema = (max = 500) =>
  z
    .string()
    .max(max, `Máximo ${max} caracteres`)
    .optional()
    .transform((value) => (value?.trim() ? value.trim() : null))

export const nameSchema = z
  .string()
  .trim()
  .min(1, 'Escribe un nombre')
  .max(120, 'Máximo 120 caracteres')
