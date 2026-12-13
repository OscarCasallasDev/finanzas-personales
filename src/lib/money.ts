const INTEGER_FORMATTER = new Intl.NumberFormat('es-CO', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})

const DECIMAL_FORMATTER = new Intl.NumberFormat('es-CO', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const COMPACT_FORMATTER = new Intl.NumberFormat('es-CO', {
  notation: 'compact',
  maximumFractionDigits: 1,
})

const PERCENT_FORMATTER = new Intl.NumberFormat('es-CO', {
  maximumFractionDigits: 1,
})

/**
 * Convierte un valor `numeric` (número o string de PostgreSQL) a centavos enteros.
 * Toda la aritmética financiera del cliente se hace en centavos para evitar
 * errores de punto flotante.
 */
export function centsFromNumeric(value: number | string | null | undefined): number {
  if (value === null || value === undefined || value === '') return 0
  const parsed = typeof value === 'string' ? Number(value) : value
  if (!Number.isFinite(parsed)) return 0
  return Math.round(parsed * 100)
}

/** Valor decimal (number) seguro para columnas `numeric(14,2)` y RPC. */
export function numericFromCents(cents: number): number {
  return Math.round(cents) / 100
}

/**
 * Interpreta un monto escrito en formato colombiano: punto = miles, coma = decimales.
 * Devuelve `null` si el valor no es un monto positivo válido.
 */
export function parseAmountInput(raw: string): number | null {
  const cleaned = raw.replace(/[^\d.,]/g, '')
  if (!cleaned) return null
  if (/^[0.,]+$/.test(cleaned)) return 0

  const commaIndex = cleaned.indexOf(',')
  let integerPart: string
  let decimalPart: string

  if (commaIndex >= 0) {
    integerPart = cleaned.slice(0, commaIndex).replace(/[.,]/g, '')
    decimalPart = cleaned.slice(commaIndex + 1).replace(/\D/g, '').slice(0, 2)
  } else {
    integerPart = cleaned.replace(/[.,]/g, '')
    decimalPart = ''
  }

  if (!integerPart && !decimalPart) return null
  const integerValue = Number(integerPart || '0')
  if (!Number.isFinite(integerValue)) return null

  const cents = integerValue * 100 + Number(decimalPart.padEnd(2, '0') || '0')
  if (!Number.isSafeInteger(cents) || cents <= 0) return null
  return cents
}

/** Como parseAmountInput pero admite vacío o cero (saldo inicial). */
export function parseAmountOrZero(raw: string): number | null {
  if (!raw.trim()) return 0
  return parseAmountInput(raw)
}

/** Formatea el texto de un input mientras se escribe (1.250.000 / 1.250.000,50). */
export function formatAmountInput(raw: string): string {
  const cleaned = raw.replace(/[^\d,]/g, '')
  const hasComma = cleaned.includes(',')
  const [integerRaw = '', ...rest] = cleaned.split(',')
  const decimals = rest.join('').slice(0, 2)
  const integerDigits = integerRaw.replace(/^0+(?=\d)/, '')
  const grouped = integerDigits.replace(/\B(?=(\d{3})+(?!\d))/g, '.')

  if (hasComma) return `${grouped || '0'},${decimals}`
  return grouped
}

/** Valor de input editable a partir de centavos: 125000000 → "1.250.000". */
export function formatCentsForInput(cents: number): string {
  if (Math.round(cents) % 100 === 0) {
    return formatAmountInput(String(Math.round(cents / 100)))
  }
  return formatAmountInput((cents / 100).toFixed(2).replace('.', ','))
}

/** `125000000` → `$ 1.250.000` (o `$ 1.250.000,50` si hay centavos). */
export function formatCOP(cents: number): string {
  if (!Number.isFinite(cents)) return '—'
  const absolute = Math.abs(cents)
  const amount = absolute % 100 === 0 ? INTEGER_FORMATTER : DECIMAL_FORMATTER
  return `${cents < 0 ? '-' : ''}$ ${amount.format(absolute / 100)}`
}

/** Igual que formatCOP pero sin símbolo de moneda. */
export function formatAmount(cents: number): string {
  if (!Number.isFinite(cents)) return '—'
  const absolute = Math.abs(cents)
  const amount = absolute % 100 === 0 ? INTEGER_FORMATTER : DECIMAL_FORMATTER
  return `${cents < 0 ? '-' : ''}${amount.format(absolute / 100)}`
}

/** Formato corto para ejes de gráficos: `$ 1,2 M`. */
export function formatCompactCOP(cents: number): string {
  if (!Number.isFinite(cents)) return '—'
  return `${cents < 0 ? '-' : ''}$ ${COMPACT_FORMATTER.format(Math.abs(cents) / 100)}`
}

export function formatPercent(value: number, digits = 0): string {
  if (!Number.isFinite(value)) return '—'
  const formatter =
    digits === 0
      ? PERCENT_FORMATTER
      : new Intl.NumberFormat('es-CO', {
          minimumFractionDigits: digits,
          maximumFractionDigits: digits,
        })
  return `${formatter.format(value)}%`
}

/** Porcentaje (0–100+) de `part` sobre `total`. Devuelve 0 si el total es 0. */
export function percentOf(part: number, total: number): number {
  if (!total) return 0
  return (part / total) * 100
}

export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(100, Math.max(0, value))
}

export function sumCents(values: readonly number[]): number {
  return values.reduce((total, value) => total + Math.round(value), 0)
}
