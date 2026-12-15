import { daysInMonth, makeISODate, todayISO } from '@/lib/dates'
import type {
  CardScheduleRow,
  Debt,
  DebtPayment,
  IncomeSchedule,
  PayPeriodPlan,
  PayPeriodRef,
  SavingsContribution,
  Transaction,
} from '@/types/domain'
import { contributionPayPeriod, payPeriodPayDate, resolvePayPeriod, transactionPayPeriod } from './pay-periods'

export type CalendarEventType = 'income' | 'expense' | 'debt' | 'card' | 'savings'
export type CalendarEventStatus =
  | 'expected'
  | 'pending'
  | 'reserved'
  | 'overdue'
  | 'paid'
  | 'planned'

export type CalendarEvent = {
  id: string
  date: string
  name: string
  amountCents: number
  type: CalendarEventType
  status: CalendarEventStatus
  period: PayPeriodRef
  detail: string | null
}

export const CALENDAR_TYPE_LABELS: Record<CalendarEventType, string> = {
  income: 'Ingresos',
  expense: 'Gastos',
  debt: 'Deudas',
  card: 'Tarjeta',
  savings: 'Ahorros',
}

export const CALENDAR_STATUS_LABELS: Record<CalendarEventStatus, string> = {
  expected: 'Esperado',
  pending: 'Pendiente',
  reserved: 'Reservado',
  overdue: 'Vencido',
  paid: 'Pagado',
  planned: 'Planificado',
}

function dateInMonth(dateISO: string, year: number, month: number): boolean {
  return dateISO.startsWith(`${year}-${String(month).padStart(2, '0')}`)
}

function schedulePayDate(schedule: IncomeSchedule, year: number, month: number): string {
  return makeISODate(
    year,
    month,
    schedule.dayRule === 'day_15' ? 15 : daysInMonth(year, month),
  )
}

/** Construye los eventos de calendario a partir de datos reales y proyecciones separadas. */
export function buildCalendarEvents(args: {
  year: number
  month: number
  transactions: readonly Transaction[]
  schedules: readonly IncomeSchedule[]
  contributions: readonly SavingsContribution[]
  debts: readonly Debt[]
  debtPayments: readonly DebtPayment[]
  cardRows: readonly CardScheduleRow[]
  plans: readonly PayPeriodPlan[]
  cardName?: string
  today?: string
}): CalendarEvent[] {
  const { year, month, transactions, schedules, contributions, debts, debtPayments, cardRows, plans } = args
  const today = args.today ?? todayISO()
  const events: CalendarEvent[] = []

  for (const schedule of schedules) {
    if (!schedule.isActive) continue
    const date = schedulePayDate(schedule, year, month)
    if (!dateInMonth(date, year, month)) continue
    if (date < schedule.startDate) continue
    if (schedule.endDate && date > schedule.endDate) continue
    const period = resolvePayPeriod(date, { kind: 'income' })
    events.push({
      id: `schedule-${schedule.id}-${date}`,
      date,
      name: schedule.name,
      amountCents: schedule.amountCents,
      type: 'income',
      status: 'expected',
      period,
      detail: 'Ingreso planificado',
    })
  }

  for (const transaction of transactions) {
    if (transaction.type === 'transfer') continue
    const date =
      transaction.type === 'expense' && transaction.status === 'pending'
        ? (transaction.dueDate ?? transaction.date)
        : transaction.date
    if (!dateInMonth(date, year, month)) continue
    const period = transactionPayPeriod(transaction)
    if (!period) continue
    events.push({
      id: `tx-${transaction.id}`,
      date,
      name: transaction.name,
      amountCents: transaction.amountCents,
      type: transaction.type === 'income' ? 'income' : 'expense',
      status:
        transaction.status === 'settled'
          ? 'paid'
          : transaction.type === 'expense' && date < today
            ? 'overdue'
            : 'pending',
      period,
      detail: transaction.expenseKind ? `Gasto ${transaction.expenseKind}` : null,
    })
  }

  for (const debt of debts) {
    if (!debt.dueDate || !dateInMonth(debt.dueDate, year, month)) continue
    const paid = debtPayments
      .filter((payment) => payment.debtId === debt.id)
      .reduce((total, payment) => total + payment.amountCents, 0)
    const outstanding = Math.max(0, debt.initialAmountCents - paid)
    if (outstanding <= 0) continue
    events.push({
      id: `debt-due-${debt.id}`,
      date: debt.dueDate,
      name: `Deuda · ${debt.name}`,
      amountCents: outstanding,
      type: 'debt',
      status: debt.dueDate < today ? 'overdue' : 'pending',
      period: resolvePayPeriod(debt.dueDate, { kind: 'expense' }),
      detail: `Prioridad ${debt.priority}`,
    })
  }

  for (const payment of debtPayments) {
    if (!dateInMonth(payment.date, year, month)) continue
    const debt = debts.find((item) => item.id === payment.debtId)
    events.push({
      id: `debt-payment-${payment.id}`,
      date: payment.date,
      name: `Pago deuda · ${debt?.name ?? ''}`,
      amountCents: payment.amountCents,
      type: 'debt',
      status: 'paid',
      period: resolvePayPeriod(payment.date, { kind: 'expense' }),
      detail: 'Pago registrado',
    })
  }

  for (const contribution of contributions) {
    if (!dateInMonth(contribution.date, year, month)) continue
    events.push({
      id: `savings-${contribution.id}`,
      date: contribution.date,
      name: contribution.isTransfer ? 'Aporte transferido' : 'Aporte reservado',
      amountCents: contribution.amountCents,
      type: 'savings',
      status: 'paid',
      period: contributionPayPeriod(contribution),
      detail: contribution.note,
    })
  }

  for (const plan of plans) {
    if (plan.plannedSavingsCents <= 0) continue
    const period = { year, month, period: plan.period }
    const payDate = payPeriodPayDate(period)
    if (!dateInMonth(payDate, year, month)) continue
    events.push({
      id: `plan-savings-${plan.id}`,
      date: payDate,
      name: 'Ahorro planificado',
      amountCents: plan.plannedSavingsCents,
      type: 'savings',
      status: 'planned',
      period,
      detail: 'Meta de la quincena',
    })
  }

  for (const row of cardRows) {
    if (!row.dueDate || !dateInMonth(row.dueDate, year, month)) continue
    events.push({
      id: `card-${row.purchaseId}-${row.installmentNumber}`,
      date: row.dueDate,
      name: `Cuota tarjeta · ${row.purchaseName}`,
      amountCents: row.actualTotalCents ?? row.projectedPaymentCents,
      type: 'card',
      status: row.isPaid ? 'paid' : row.dueDate < today ? 'overdue' : 'pending',
      period: resolvePayPeriod(row.dueDate, { kind: 'expense' }),
      detail: `${args.cardName ?? 'Tarjeta'} · cuota ${row.installmentNumber}`,
    })
  }

  return events.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name))
}

export function todayCalendarMonth(): { year: number; month: number } {
  const today = todayISO()
  return { year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) }
}
