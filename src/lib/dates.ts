import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import type { ISODate, Period } from '@/types/domain'

export const APP_TIME_ZONE = 'America/Bogota'

export const MONTH_SHORT_LABELS = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
] as const

export const MONTH_LABELS = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
] as const

export function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

/** Fecha actual en America/Bogota como `YYYY-MM-DD` (sin conversiones UTC). */
export function todayISO(): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: APP_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())

  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? ''
  return `${pick('year')}-${pick('month')}-${pick('day')}`
}

export function currentPeriod(): Period {
  const [year, month] = todayISO().split('-')
  return { year: Number(year), month: Number(month) }
}

export function makeISODate(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

export function addDaysISO(dateISO: ISODate, days: number): ISODate {
  const [year, month, day] = dateISO.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day + days))
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`
}

export function addMonthsToPeriod(period: Period, delta: number): Period {
  const total = period.year * 12 + (period.month - 1) + delta
  const year = Math.floor(total / 12)
  return { year, month: (total % 12) + 1 }
}

export function isSamePeriod(a: Period, b: Period): boolean {
  return a.year === b.year && a.month === b.month
}

export function isDateInPeriod(dateISO: ISODate, period: Period): boolean {
  return dateISO.startsWith(`${period.year}-${pad2(period.month)}`)
}

export function isDateInYear(dateISO: ISODate, year: number): boolean {
  return dateISO.startsWith(`${year}-`)
}

export function periodKey(period: Period): string {
  return `${period.year}-${pad2(period.month)}`
}

export function periodLabel(period: Period, style: 'long' | 'short' = 'long'): string {
  if (style === 'short') {
    return `${MONTH_SHORT_LABELS[period.month - 1]} ${String(period.year).slice(2)}`
  }
  return `${MONTH_LABELS[period.month - 1]} ${period.year}`
}

export function formatDate(dateISO: ISODate, pattern = 'd MMM yyyy'): string {
  const date = parseISO(`${dateISO}T00:00:00`)
  return format(date, pattern, { locale: es })
}

export function formatDateShort(dateISO: ISODate): string {
  return formatDate(dateISO, 'd MMM yyyy')
}

/** Etiqueta relativa de vencimiento: vencida, hoy o en N días. */
export function dueDateLabel(dateISO: ISODate, referenceISO = todayISO()): string {
  const days = differenceInCalendarDays(
    parseISO(`${dateISO}T00:00:00`),
    parseISO(`${referenceISO}T00:00:00`),
  )
  if (days === 0) return 'Vence hoy'
  if (days === 1) return 'Vence mañana'
  if (days === -1) return 'Venció ayer'
  if (days < 0) return `Venció hace ${Math.abs(days)} días`
  return `Vence en ${days} días`
}

export function currentYear(): number {
  return currentPeriod().year
}

/** Rango de años para selectores, incluyendo presente y futuro cercano. */
export function availableYears(extraPast = 5, extraFuture = 3): number[] {
  const year = currentYear()
  const start = year - extraPast
  const end = year + extraFuture
  return Array.from({ length: end - start + 1 }, (_, index) => end - index)
}
