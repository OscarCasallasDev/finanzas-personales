import { z } from 'zod'
import { parseAmountInput, parseAmountOrZero } from '@/lib/money'
import { amountInputSchema, isoDateSchema } from '@/lib/validation'

const optionalDate = z
  .union([isoDateSchema, z.literal('')])
  .optional()
  .transform((value) => (value ? value : null))

const optionalDateInput = z.union([isoDateSchema, z.literal('')]).optional()

const day = (label: string) =>
  z
    .string()
    .regex(/^\d{1,2}$/, label)
    .refine((value) => Number(value) >= 1 && Number(value) <= 31, label)

const optionalDay = z
  .string()
  .optional()
  .refine(
    (value) => !value || (Number(value) >= 1 && Number(value) <= 31),
    'Día entre 1 y 31',
  )

export const cardFormSchema = z.object({
  name: z.string().trim().min(1, 'Escribe un nombre').max(100),
  issuer: z.string().trim().max(60).optional(),
  brand: z.string().trim().max(40).optional(),
  lastFour: z
    .string()
    .trim()
    .optional()
    .refine((value) => !value || /^\d{4}$/.test(value), 'Últimos 4 dígitos'),
  statementDay: day('Día de corte entre 1 y 31'),
  paymentDueDay: optionalDay,
  statementConfirmed: z.boolean(),
  paymentDueConfirmed: z.boolean(),
})

export type CardFormValues = z.infer<typeof cardFormSchema>

const percentText = (label: string, max: number) =>
  z
    .string()
    .optional()
    .refine((value) => {
      if (!value?.trim()) return true
      const n = Number(value.replace(',', '.'))
      return Number.isFinite(n) && n >= 0 && n <= max
    }, label)

/** Configuración completa: datos de la tarjeta + tasa vigente. */
export const cardConfigFormSchema = cardFormSchema.extend({
  monthlyRate: percentText('Tasa entre 0 y 100%', 100),
  annualEffectiveRate: percentText('Tasa entre 0 y 1000%', 1000),
  rateEffectiveFrom: z.string().optional(),
  rateSource: z.string().trim().max(300).optional(),
  rateConfirmed: z.boolean(),
})

export type CardConfigFormValues = z.infer<typeof cardConfigFormSchema>

export const rateFormSchema = z.object({
  monthlyRate: z
    .string()
    .min(1, 'Ingresa la tasa mensual')
    .refine((value) => {
      const n = Number(value.replace(',', '.'))
      return Number.isFinite(n) && n >= 0 && n <= 100
    }, 'Tasa entre 0 y 100%'),
  annualEffectiveRate: z
    .string()
    .optional()
    .refine((value) => {
      if (!value) return true
      const n = Number(value.replace(',', '.'))
      return Number.isFinite(n) && n >= 0 && n <= 1000
    }, 'Tasa entre 0 y 1000%'),
  effectiveFrom: isoDateSchema,
  source: z.string().trim().max(300).optional(),
  isConfirmed: z.boolean(),
})

export type RateFormValues = z.infer<typeof rateFormSchema>

const optionalPositiveAmount = z
  .string()
  .optional()
  .refine((value) => !value || parseAmountInput(value) !== null, 'Monto inválido')

export const purchaseFormSchema = z.object({
  name: z.string().trim().min(1, 'Escribe un nombre').max(120),
  capital: amountInputSchema,
  installments: z
    .string()
    .min(1, 'Número de cuotas')
    .refine((value) => {
      const n = Number(value)
      return Number.isInteger(n) && n >= 1 && n <= 120
    }, 'Entre 1 y 120 cuotas'),
  purchaseDate: optionalDateInput,
  firstStatementDate: optionalDateInput,
  bankInstallmentAmount: optionalPositiveAmount,
  interestRateId: z.string().optional(),
  notes: z.string().trim().max(500).optional(),
})

export type PurchaseFormValues = z.infer<typeof purchaseFormSchema>

export const cardPaymentFormSchema = z.object({
  amount: amountInputSchema,
  interest: z
    .string()
    .optional()
    .refine((value) => !value || parseAmountInput(value) !== null, 'Interés inválido'),
  date: isoDateSchema,
  accountId: z.string().min(1, 'Selecciona la cuenta de pago'),
  note: z.string().trim().max(300).optional(),
})

export type CardPaymentFormValues = z.infer<typeof cardPaymentFormSchema>

export const cardActualFormSchema = z.object({
  statementDate: optionalDateInput,
  dueDate: optionalDateInput,
  principal: z
    .string()
    .refine((value) => parseAmountOrZero(value) !== null, 'Capital inválido'),
  interest: z
    .string()
    .optional()
    .refine((value) => !value || parseAmountOrZero(value) !== null, 'Interés inválido'),
  paidDate: optionalDateInput,
  note: z.string().trim().max(300).optional(),
})

export type CardActualFormValues = z.infer<typeof cardActualFormSchema>

export { optionalDate }
