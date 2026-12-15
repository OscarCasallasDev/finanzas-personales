import { useEffect, useMemo, useState } from 'react'
import {
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
} from 'date-fns'
import { CalendarDays } from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { PeriodSelector } from '@/components/shared/period-selector'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { ErrorState, LoadingBlock } from '@/components/shared/states'
import { usePeriod } from '@/hooks/use-period'
import { useTransactions } from '@/hooks/use-transactions'
import { useIncomeSchedules } from '@/hooks/use-income-schedules'
import { useSavingsContributions } from '@/hooks/use-savings'
import { useDebtPayments, useDebts } from '@/hooks/use-debts'
import {
  useCardActuals,
  useCardPurchases,
  useCardRates,
  useCreditCards,
} from '@/hooks/use-credit-cards'
import { usePayPeriodPlans } from '@/hooks/use-pay-period-plans'
import {
  buildCalendarEvents,
  CALENDAR_STATUS_LABELS,
  CALENDAR_TYPE_LABELS,
  type CalendarEvent,
  type CalendarEventType,
} from '@/domain/financial-calendar'
import { buildCardScheduleRows } from '@/domain/credit-card'
import { PAY_PERIOD_LABELS } from '@/domain/pay-periods'
import { formatDate, formatDateShort, todayISO } from '@/lib/dates'
import { formatCOP, sumCents } from '@/lib/money'
import { cn, toErrorMessage } from '@/lib/utils'
import { ObligationPaymentDialog } from '@/modules/expenses/components/obligation-payment-dialog'
import type { Transaction } from '@/types/domain'

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']

const TYPE_STYLES: Record<CalendarEventType, { dot: string; chip: string; badge: 'income' | 'expense' | 'warning' | 'info' | 'default' }> = {
  income: { dot: 'bg-income', chip: 'bg-income/10 text-income', badge: 'income' },
  expense: { dot: 'bg-expense', chip: 'bg-expense/10 text-expense', badge: 'expense' },
  debt: { dot: 'bg-warning', chip: 'bg-warning/10 text-warning', badge: 'warning' },
  card: { dot: 'bg-info', chip: 'bg-info/10 text-info', badge: 'info' },
  savings: { dot: 'bg-primary', chip: 'bg-primary/10 text-primary', badge: 'default' },
}

function statusBadgeVariant(
  status: CalendarEvent['status'],
): 'income' | 'expense' | 'warning' | 'info' | 'muted' {
  if (status === 'paid') return 'income'
  if (status === 'overdue') return 'expense'
  if (status === 'reserved') return 'info'
  if (status === 'pending') return 'warning'
  return 'muted'
}

export function FinancialCalendarPage() {
  const { period } = usePeriod()
  const [typeFilter, setTypeFilter] = useState<'all' | CalendarEventType>('all')
  const [periodFilter, setPeriodFilter] = useState<'all' | 'mid' | 'end'>('all')
  const [selectedDate, setSelectedDate] = useState(todayISO())
  const [paymentTransaction, setPaymentTransaction] = useState<Transaction | null>(null)

  const transactionsQuery = useTransactions()
  const schedulesQuery = useIncomeSchedules()
  const contributionsQuery = useSavingsContributions()
  const debtsQuery = useDebts()
  const debtPaymentsQuery = useDebtPayments()
  const plansQuery = usePayPeriodPlans()
  const cardsQuery = useCreditCards()
  const ratesQuery = useCardRates()
  const purchasesQuery = useCardPurchases()
  const actualsQuery = useCardActuals()

  const loading =
    transactionsQuery.isPending ||
    schedulesQuery.isPending ||
    contributionsQuery.isPending ||
    debtsQuery.isPending ||
    debtPaymentsQuery.isPending ||
    plansQuery.isPending ||
    cardsQuery.isPending ||
    ratesQuery.isPending ||
    purchasesQuery.isPending ||
    actualsQuery.isPending
  const error =
    transactionsQuery.error ??
    schedulesQuery.error ??
    contributionsQuery.error ??
    debtsQuery.error ??
    debtPaymentsQuery.error ??
    plansQuery.error ??
    cardsQuery.error ??
    ratesQuery.error ??
    purchasesQuery.error ??
    actualsQuery.error

  const transactions = transactionsQuery.data ?? []
  const schedules = schedulesQuery.data ?? []
  const contributions = contributionsQuery.data ?? []
  const debts = debtsQuery.data ?? []
  const debtPayments = debtPaymentsQuery.data ?? []
  const plans = plansQuery.data ?? []
  const cards = cardsQuery.data ?? []
  const rates = ratesQuery.data ?? []
  const purchases = purchasesQuery.data ?? []
  const actuals = actualsQuery.data ?? []

  const card = cards.find((item) => item.isActive) ?? cards[0] ?? null
  const cardPurchases = card ? purchases.filter((purchase) => purchase.cardId === card.id) : []
  const cardActuals = card
    ? actuals.filter((actual) =>
        cardPurchases.some((purchase) => purchase.id === actual.purchaseId),
      )
    : []
  const cardRows = card
    ? buildCardScheduleRows({
        card,
        purchases: cardPurchases,
        rates: rates.filter((rate) => rate.cardId === card.id),
        actuals: cardActuals,
      })
    : []

  const events = useMemo(
    () =>
      buildCalendarEvents({
        year: period.year,
        month: period.month,
        transactions,
        schedules,
        contributions,
        debts,
        debtPayments,
        cardRows,
        plans,
        cardName: card?.name,
      }),
    [period, transactions, schedules, contributions, debts, debtPayments, cardRows, plans, card],
  )

  const filteredEvents = events.filter((event) => {
    if (typeFilter !== 'all' && event.type !== typeFilter) return false
    if (periodFilter !== 'all' && event.period.period !== periodFilter) return false
    return true
  })
  const eventsByDate = new Map<string, CalendarEvent[]>()
  for (const event of filteredEvents) {
    const list = eventsByDate.get(event.date) ?? []
    list.push(event)
    eventsByDate.set(event.date, list)
  }

  const monthDate = new Date(period.year, period.month - 1, 1)
  const calendarDays = eachDayOfInterval({
    start: startOfWeek(startOfMonth(monthDate), { weekStartsOn: 1 }),
    end: endOfWeek(endOfMonth(monthDate), { weekStartsOn: 1 }),
  })

  useEffect(() => {
    const today = todayISO()
    if (today.startsWith(`${period.year}-${String(period.month).padStart(2, '0')}`)) {
      setSelectedDate(today)
    } else {
      setSelectedDate(`${period.year}-${String(period.month).padStart(2, '0')}-01`)
    }
  }, [period.year, period.month])

  const selectedEvents = eventsByDate.get(selectedDate) ?? []
  const transactionForEvent = (event: CalendarEvent): Transaction | undefined => {
    if (!event.id.startsWith('tx-')) return undefined
    const id = event.id.slice(3)
    return transactions.find((transaction) => transaction.id === id)
  }
  const totals = {
    income: sumCents(filteredEvents.filter((event) => event.type === 'income').map((event) => event.amountCents)),
    expense: sumCents(filteredEvents.filter((event) => event.type === 'expense').map((event) => event.amountCents)),
  }

  if (loading) {
    return (
      <>
        <PageHeader title="Calendario financiero" description="Ingresos, vencimientos, cuotas y ahorros en un solo lugar." />
        <LoadingBlock />
      </>
    )
  }

  if (error) {
    return (
      <>
        <PageHeader title="Calendario financiero" description="Ingresos, vencimientos, cuotas y ahorros." />
        <ErrorState
          message={toErrorMessage(error)}
          onRetry={() => {
            void transactionsQuery.refetch()
            void schedulesQuery.refetch()
            void contributionsQuery.refetch()
            void debtsQuery.refetch()
            void debtPaymentsQuery.refetch()
            void plansQuery.refetch()
            void cardsQuery.refetch()
          }}
        />
      </>
    )
  }

  return (
    <>
      <PageHeader
        title="Calendario financiero"
        description="Cada evento indica su quincena. Las proyecciones de tarjeta se muestran aparte de los pagos reales."
        actions={<PeriodSelector />}
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Select value={typeFilter} onValueChange={(value) => setTypeFilter(value as typeof typeFilter)}>
            <SelectTrigger className="sm:w-48" aria-label="Tipo de evento">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos los eventos</SelectItem>
              {Object.entries(CALENDAR_TYPE_LABELS).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={periodFilter}
            onValueChange={(value) => setPeriodFilter(value as typeof periodFilter)}
          >
            <SelectTrigger className="sm:w-48" aria-label="Filtrar por quincena">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Ambas quincenas</SelectItem>
              <SelectItem value="mid">Quincena del 15</SelectItem>
              <SelectItem value="end">Fin de mes</SelectItem>
            </SelectContent>
          </Select>
          <div className="flex flex-wrap gap-3 text-[11px] text-muted">
            <span className="inline-flex items-center gap-1">
              <span className="size-2 rounded-full bg-income" /> Ingresos {formatCOP(totals.income)}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="size-2 rounded-full bg-expense" /> Gastos {formatCOP(totals.expense)}
            </span>
          </div>
        </div>
      </PageHeader>

      <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
        <Card>
          <CardContent className="p-4 sm:p-5">
            <div className="mb-2 grid grid-cols-7 gap-1">
              {WEEKDAYS.map((day) => (
                <div key={day} className="py-1 text-center text-[10px] font-semibold uppercase tracking-wide text-subtle">
                  {day}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {calendarDays.map((day) => {
                const dateISO = format(day, 'yyyy-MM-dd')
                const dayEvents = eventsByDate.get(dateISO) ?? []
                const inMonth = isSameMonth(day, monthDate)
                const isSelected = selectedDate === dateISO
                const isToday = isSameDay(day, parseISO(`${todayISO()}T00:00:00`))
                return (
                  <button
                    key={dateISO}
                    type="button"
                    onClick={() => setSelectedDate(dateISO)}
                    className={cn(
                      'min-h-[54px] rounded-lg border p-1 text-left align-top transition-colors sm:min-h-[90px] sm:p-1.5',
                      inMonth ? 'border-border bg-surface/40' : 'border-transparent bg-transparent text-subtle/40',
                      isSelected ? 'border-primary/60 bg-primary/[0.05]' : 'hover:border-border-strong',
                      !inMonth && 'opacity-60',
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={cn(
                          'grid size-5 place-items-center rounded-full text-[10px]',
                          isToday ? 'bg-primary text-primary-foreground' : inMonth ? 'text-foreground' : 'text-subtle',
                        )}
                      >
                        {format(day, 'd')}
                      </span>
                      {dayEvents.length > 0 && (
                        <span className="text-[9px] text-subtle">{dayEvents.length}</span>
                      )}
                    </div>
                    <div className="mt-1 hidden space-y-0.5 sm:block">
                      {dayEvents.slice(0, 2).map((event) => (
                        <div
                          key={event.id}
                          className={cn('truncate rounded px-1 py-0.5 text-[9px]', TYPE_STYLES[event.type].chip)}
                        >
                          {event.name}
                        </div>
                      ))}
                      {dayEvents.length > 2 && (
                        <p className="text-[9px] text-subtle">+{dayEvents.length - 2} más</p>
                      )}
                    </div>
                    <div className="mt-1 flex gap-0.5 sm:hidden">
                      {dayEvents.slice(0, 3).map((event) => (
                        <span key={event.id} className={cn('size-1 rounded-full', TYPE_STYLES[event.type].dot)} />
                      ))}
                    </div>
                  </button>
                )
              })}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="capitalize">{formatDate(selectedDate, "EEEE d 'de' MMMM")}</CardTitle>
          </CardHeader>
          <CardContent>
            {selectedEvents.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-8 text-center">
                <CalendarDays className="size-6 text-subtle" />
                <p className="text-sm text-muted">Sin eventos para este día.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {selectedEvents.map((event) => (
                  <div key={event.id} className="rounded-xl border border-border bg-surface/50 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{event.name}</p>
                        <p className="text-[11px] text-subtle">
                          {CALENDAR_TYPE_LABELS[event.type]}
                          {event.detail ? ` · ${event.detail}` : ''}
                        </p>
                      </div>
                      <Badge variant={statusBadgeVariant(event.status)}>
                        {CALENDAR_STATUS_LABELS[event.status]}
                      </Badge>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                      <span className="text-subtle">
                        {PAY_PERIOD_LABELS[event.period.period]} · {formatDateShort(event.date)}
                      </span>
                      <span className="tabular font-semibold">{formatCOP(event.amountCents)}</span>
                    </div>
                    {(() => {
                      const transaction = transactionForEvent(event)
                      if (
                        !transaction ||
                        transaction.type !== 'expense' ||
                        transaction.status !== 'pending'
                      ) {
                        return null
                      }
                      return (
                        <Button
                          size="sm"
                          variant="secondary"
                          className="mt-2 w-full"
                          onClick={() => setPaymentTransaction(transaction)}
                        >
                          Marcar como pagado
                        </Button>
                      )
                    })()}
                  </div>
                ))}
              </div>
            )}
            <div className="mt-4 flex flex-wrap gap-3 border-t border-border/70 pt-3 text-[10px] text-subtle">
              {Object.entries(TYPE_STYLES).map(([type, style]) => (
                <span key={type} className="inline-flex items-center gap-1">
                  <span className={cn('size-1.5 rounded-full', style.dot)} />
                  {CALENDAR_TYPE_LABELS[type as CalendarEventType]}
                </span>
              ))}
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-subtle">
              Las cuotas de tarjeta sin fecha de pago configurada no aparecen en el calendario.
              Revisa la tarjeta para completar corte y pago.
            </p>
          </CardContent>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>Eventos del mes</CardTitle>
        </CardHeader>
        <CardContent>
          {filteredEvents.length === 0 ? (
            <p className="py-6 text-center text-sm text-subtle">
              No hay eventos con los filtros seleccionados.
            </p>
          ) : (
            <div className="divide-y divide-border/70">
              {filteredEvents.map((event) => (
                <div key={event.id} className="flex items-center gap-3 py-2.5">
                  <span className={cn('size-2 shrink-0 rounded-full', TYPE_STYLES[event.type].dot)} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{event.name}</p>
                    <p className="text-[11px] text-subtle">
                      {formatDate(event.date, 'd MMM')} · {PAY_PERIOD_LABELS[event.period.period]}
                    </p>
                  </div>
                  <Badge variant={statusBadgeVariant(event.status)}>
                    {CALENDAR_STATUS_LABELS[event.status]}
                  </Badge>
                  <span className="tabular text-sm font-medium">{formatCOP(event.amountCents)}</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <ObligationPaymentDialog
        open={paymentTransaction !== null}
        onOpenChange={(open) => !open && setPaymentTransaction(null)}
        transaction={paymentTransaction}
      />
    </>
  )
}
