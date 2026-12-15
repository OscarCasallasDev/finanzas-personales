import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Banknote,
  CalendarClock,
  CreditCard as CreditCardIcon,
  Pencil,
  Percent,
  Plus,
  Settings2,
  Target,
  Trash2,
} from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { EmptyState, ErrorState, LoadingBlock } from '@/components/shared/states'
import { StatCard } from '@/components/shared/stat-card'
import { CurrencyField } from '@/components/shared/form-fields'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Progress } from '@/components/ui/progress'
import { useToast } from '@/components/ui/toast'
import { useAccounts } from '@/hooks/use-accounts'
import {
  useEnsureCardReserveTarget,
  usePhase3Ready,
  useReserveAllocations,
  useReserveTargets,
} from '@/hooks/use-reserves'
import {
  useCardActuals,
  useCardPayments,
  useCardPurchases,
  useCardRates,
  useCreditCards,
  useDeleteCardPayment,
  useDeleteCardPurchase,
} from '@/hooks/use-credit-cards'
import {
  aggregateCardCycles,
  buildCardScheduleRows,
  buildCardSummary,
  cardOutstanding,
  resolvePurchaseRate,
  simulateCardScenarios,
} from '@/domain/credit-card'
import { buildReserveProgress } from '@/domain/reserves'
import { payPeriodLabel } from '@/domain/pay-periods'
import { addMonthsToPeriod, currentPeriod, formatDateShort, MONTH_LABELS, periodLabel, todayISO } from '@/lib/dates'
import {
  formatCentsForInput,
  formatCOP,
  parseAmountOrZero,
} from '@/lib/money'
import { cn, toErrorMessage } from '@/lib/utils'
import type {
  CardInstallmentActual,
  CardPurchase,
  CardScheduleRow,
  CreditCard,
  ReserveAllocation,
} from '@/types/domain'
import { CardActualDialog, CardPaymentDialog, PurchaseActualsDialog, PurchaseDialog } from '../components/card-purchase-dialogs'
import { CardRateDialog, CreditCardDialog } from '../components/card-settings-dialogs'
import { ReserveAllocationDialog } from '@/modules/reservas/components/reserve-allocation-dialog'
import { ReserveTargetDialog } from '@/modules/reservas/components/reserve-target-dialog'

function completionLabel(months: number): string {
  if (months <= 0) return '—'
  const period = addMonthsToPeriod(currentPeriod(), months)
  return periodLabel(period)
}

export function CreditCardPage() {
  const toast = useToast()
  const cardsQuery = useCreditCards()
  const ratesQuery = useCardRates()
  const purchasesQuery = useCardPurchases()
  const actualsQuery = useCardActuals()
  const paymentsQuery = useCardPayments()
  const accountsQuery = useAccounts()
  const deletePurchase = useDeleteCardPurchase()
  const deletePayment = useDeleteCardPayment()
  const phase3Ready = usePhase3Ready()
  const reserveTargetsQuery = useReserveTargets(phase3Ready)
  const reserveAllocationsQuery = useReserveAllocations(phase3Ready)
  const ensureCardTarget = useEnsureCardReserveTarget()

  const [tab, setTab] = useState('resumen')
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null)
  const [cardDialogOpen, setCardDialogOpen] = useState(false)
  const [editingCard, setEditingCard] = useState<CreditCard | null>(null)
  const [rateDialogOpen, setRateDialogOpen] = useState(false)
  const [editingRateId, setEditingRateId] = useState<string | null>(null)
  const [purchaseDialogOpen, setPurchaseDialogOpen] = useState(false)
  const [editingPurchase, setEditingPurchase] = useState<CardPurchase | null>(null)
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false)
  const [actualsPurchase, setActualsPurchase] = useState<CardPurchase | null>(null)
  const [actualRow, setActualRow] = useState<CardScheduleRow | null>(null)
  const [editingActual, setEditingActual] = useState<CardInstallmentActual | null>(null)
  const [deletingPurchase, setDeletingPurchase] = useState<CardPurchase | null>(null)
  const [deletingPaymentId, setDeletingPaymentId] = useState<string | null>(null)
  const [extraMonthly, setExtraMonthly] = useState('')
  const [targetPurchaseId, setTargetPurchaseId] = useState('')
  const [monthlyLimit, setMonthlyLimit] = useState(formatCentsForInput(20_000_000))
  const [reserveAllocationOpen, setReserveAllocationOpen] = useState(false)
  const [editReserveTargetOpen, setEditReserveTargetOpen] = useState(false)

  const cards = cardsQuery.data ?? []
  const rates = ratesQuery.data ?? []
  const purchases = purchasesQuery.data ?? []
  const actuals = actualsQuery.data ?? []
  const payments = paymentsQuery.data ?? []
  const accounts = accountsQuery.data ?? []

  const card = cards.find((item) => item.id === selectedCardId) ?? cards[0] ?? null
  const cardRates = card ? rates.filter((rate) => rate.cardId === card.id) : []
  const cardPurchases = card
    ? purchases.filter((purchase) => purchase.cardId === card.id)
    : []
  const cardActuals = card
    ? actuals.filter((actual) =>
        cardPurchases.some((purchase) => purchase.id === actual.purchaseId),
      )
    : []
  const cardPayments = card ? payments.filter((payment) => payment.cardId === card.id) : []
  const accountMap = new Map(accounts.map((account) => [account.id, account]))

  const rows = useMemo(
    () =>
      card
        ? buildCardScheduleRows({
            card,
            purchases: cardPurchases,
            rates: cardRates,
            actuals: cardActuals,
          })
        : [],
    [card, cardPurchases, cardRates, cardActuals],
  )
  const cycles = useMemo(() => aggregateCardCycles(rows), [rows])
  const summary = useMemo(
    () =>
      card
        ? buildCardSummary({
            card,
            purchases: cardPurchases,
            rates: cardRates,
            actuals: cardActuals,
            payments: cardPayments,
            today: todayISO(),
          })
        : null,
    [card, cardPurchases, cardRates, cardActuals, cardPayments],
  )
  const outstanding = card ? cardOutstanding(cardPurchases, cardPayments) : 0
  const latestRate = cardRates[0] ?? null
  const scenarios = useMemo(
    () =>
      simulateCardScenarios({
        purchases: cardPurchases,
        rates: cardRates,
        payments: cardPayments,
        extraMonthlyCents: parseAmountOrZero(extraMonthly) ?? 0,
        targetPurchaseId: targetPurchaseId || null,
      }),
    [cardPurchases, cardRates, cardPayments, extraMonthly, targetPurchaseId],
  )
  const spendingLimit = parseAmountOrZero(monthlyLimit) ?? 0
  const baseScenario = scenarios[0]
  const reserveTargets = phase3Ready ? (reserveTargetsQuery.data ?? []) : []
  const reserveAllocations: ReserveAllocation[] = phase3Ready
    ? (reserveAllocationsQuery.data ?? [])
    : []
  const cardReserveTarget = card
    ? reserveTargets.find(
        (target) => target.isActive && target.kind === 'card' && target.linkedId === card.id,
      ) ?? null
    : null
  const cardReserveProgress = cardReserveTarget
    ? buildReserveProgress([cardReserveTarget], reserveAllocations)[0] ?? null
    : null
  const reservesLoading =
    phase3Ready && (reserveTargetsQuery.isPending || reserveAllocationsQuery.isPending)
  const reservesError = phase3Ready ? (reserveTargetsQuery.error ?? reserveAllocationsQuery.error) : null

  const loading =
    cardsQuery.isPending ||
    ratesQuery.isPending ||
    purchasesQuery.isPending ||
    actualsQuery.isPending ||
    paymentsQuery.isPending ||
    accountsQuery.isPending
  const error =
    cardsQuery.error ?? ratesQuery.error ?? purchasesQuery.error ?? actualsQuery.error ?? paymentsQuery.error

  if (loading) {
    return (
      <>
        <PageHeader title="Tarjeta BBVA" description="Compras, cuotas, pagos y reserva de tu tarjeta." />
        <LoadingBlock />
      </>
    )
  }

  if (error) {
    return (
      <>
        <PageHeader title="Tarjeta BBVA" description="Compras, cuotas, pagos y reserva de tu tarjeta." />
        <ErrorState
          message={toErrorMessage(error)}
          onRetry={() => {
            void cardsQuery.refetch()
            void ratesQuery.refetch()
            void purchasesQuery.refetch()
            void actualsQuery.refetch()
            void paymentsQuery.refetch()
          }}
        />
      </>
    )
  }

  const openNewCard = () => {
    setEditingCard(null)
    setCardDialogOpen(true)
  }
  const openNewPurchase = () => {
    setEditingPurchase(null)
    setPurchaseDialogOpen(true)
  }
  const openEditRate = (rateId: string | null) => {
    setEditingRateId(rateId)
    setRateDialogOpen(true)
  }
  const openActual = (row: CardScheduleRow, actual: CardInstallmentActual | null) => {
    setActualRow(row)
    setEditingActual(actual)
  }
  const activeTargetId = targetPurchaseId || cardPurchases[0]?.id || ''

  const createOrUpdateCardTarget = async () => {
    if (!card || !summary) return
    try {
      await ensureCardTarget.mutateAsync({
        cardId: card.id,
        name: cardReserveTarget?.name ?? `Pago tarjeta ${card.name}`,
        targetAmountCents: summary.nextAmountCents,
        dueDate: summary.nextDueDate,
      })
      toast.success(
        cardReserveTarget
          ? 'Reserva actualizada con la cuota estimada.'
          : 'Reserva creada para el próximo pago.',
      )
    } catch (mutationError) {
      toast.error(toErrorMessage(mutationError))
    }
  }

  const reserveNeedsUpdate = Boolean(
    cardReserveTarget &&
      summary &&
      summary.nextAmountCents > 0 &&
      (cardReserveTarget.targetAmountCents !== summary.nextAmountCents ||
        cardReserveTarget.dueDate !== summary.nextDueDate),
  )

  return (
    <>
      <PageHeader
        title="Tarjeta BBVA"
        description="Compras, cuotas, pagos y reserva de tu tarjeta."
        actions={
          card ? (
            <>
              <Button variant="secondary" onClick={() => setPaymentDialogOpen(true)}>
                <Banknote className="size-4" />
                Registrar pago
              </Button>
              <Button onClick={openNewPurchase}>
                <Plus className="size-4" />
                Nueva compra
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  setEditingCard(card)
                  setCardDialogOpen(true)
                }}
              >
                <Settings2 className="size-4" />
                Configurar tarjeta
              </Button>
            </>
          ) : (
            <Button onClick={openNewCard}>
              <Plus className="size-4" />
              Crear tarjeta
            </Button>
          )
        }
      >
        {cards.length > 1 && (
          <Select
            value={card?.id ?? ''}
            onValueChange={(value) => setSelectedCardId(value)}
          >
            <SelectTrigger className="sm:w-64" aria-label="Tarjeta">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {cards.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  {item.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </PageHeader>

      {!card ? (
        <EmptyState
          icon={CreditCardIcon}
          title="Aún no tienes una tarjeta registrada"
          description="Registra tu tarjeta para controlar compras, cuotas y pagos."
          action={<Button onClick={openNewCard}>Crear tarjeta</Button>}
        />
      ) : (
        <div className="space-y-4">
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList className="w-full justify-start overflow-x-auto sm:w-auto">
              <TabsTrigger value="resumen">Resumen</TabsTrigger>
              <TabsTrigger value="compras">Compras</TabsTrigger>
              <TabsTrigger value="cuotas">Cuotas</TabsTrigger>
              <TabsTrigger value="simulador">Simulador</TabsTrigger>
              <TabsTrigger value="tasas">Tasas y pagos</TabsTrigger>
            </TabsList>

            <TabsContent value="resumen" className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <StatCard
                  label="Saldo pendiente"
                  value={formatCOP(outstanding)}
                  icon={CreditCardIcon}
                  tone="expense"
                  hint={`${formatCOP(summary?.paidPrincipalCents ?? 0)} pagado`}
                />
                <StatCard
                  label="Fecha límite"
                  value={
                    summary?.nextDueDate
                      ? formatDateShort(summary.nextDueDate)
                      : 'Por confirmar'
                  }
                  icon={CalendarClock}
                  tone="warning"
                  hint={
                    summary?.nextCycle
                      ? `Ciclo ${summary.nextCycle}`
                      : 'Configura la fecha de pago'
                  }
                />
                <StatCard
                  label="Cuota estimada"
                  value={formatCOP(summary?.nextAmountCents ?? 0)}
                  icon={Banknote}
                  tone="info"
                  hint={latestRate ? `${latestRate.monthlyRate}% mensual` : 'Sin tasa registrada'}
                />
              </div>

          <Card className="p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-primary/20 to-info/10 text-primary">
                  <CreditCardIcon className="size-5" />
                </span>
                <div>
                  <p className="font-semibold">{card.name}</p>
                  <p className="text-xs text-subtle">
                    {card.issuer} {card.brand}
                    {card.lastFour ? ` · **** ${card.lastFour}` : ''}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Badge variant={card.statementConfirmed ? 'income' : 'warning'}>
                      Corte día {card.statementDay}
                      {card.statementConfirmed ? ' · confirmado' : ' · por confirmar'}
                    </Badge>
                    <Badge variant={card.paymentDueConfirmed ? 'income' : 'warning'}>
                      Pago {card.paymentDueDay ? `día ${card.paymentDueDay}` : 'pendiente'}
                      {card.paymentDueConfirmed ? ' · confirmado' : ' · por confirmar'}
                    </Badge>
                    {card.previousStatementDate && card.previousPaymentDueDate && (
                      <Badge variant="outline">
                        Corte anterior {formatDateShort(card.previousStatementDate)} · límite{' '}
                        {formatDateShort(card.previousPaymentDueDate)}
                      </Badge>
                    )}
                    {latestRate && (
                      <Badge variant={latestRate.isConfirmed ? 'income' : 'outline'}>
                        {latestRate.monthlyRate}% mensual
                        {latestRate.isConfirmed ? '' : ' · estimada'}
                      </Badge>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setEditingCard(card)
                    setCardDialogOpen(true)
                  }}
                >
                  <Settings2 className="size-3.5" />
                  Configurar tarjeta
                </Button>
                {!card.paymentDueDay && (
                  <span className="self-center text-[11px] text-warning">
                    Configura la fecha de pago para calcular el próximo vencimiento.
                  </span>
                )}
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Target className="size-4 text-primary" />
                  Reserva del próximo pago
                </CardTitle>
                <CardDescription>
                  Aparta dinero desde tus quincenas. No es un pago realizado.
                </CardDescription>
              </div>
              {phase3Ready && cardReserveTarget && (
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/reservas">Ver todas</Link>
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {!phase3Ready ? (
                <p className="text-xs leading-relaxed text-subtle">
                  Las reservas entre quincenas se activan con la migración de fase 3.{' '}
                  <Link to="/reservas" className="text-primary hover:underline">
                    Ver reservas
                  </Link>
                </p>
              ) : reservesLoading ? (
                <p className="text-xs text-subtle">Cargando reserva…</p>
              ) : reservesError ? (
                <p className="text-xs text-expense">{toErrorMessage(reservesError)}</p>
              ) : !cardReserveTarget ? (
                <div className="space-y-3">
                  {summary && summary.nextAmountCents > 0 ? (
                    <>
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="text-sm text-muted">
                          Próximo pago estimado:{' '}
                          <span className="tabular font-semibold text-foreground">
                            {formatCOP(summary.nextAmountCents)}
                          </span>
                        </p>
                        <p className="text-xs text-subtle">
                          {summary.nextDueDate
                            ? `Límite ${formatDateShort(summary.nextDueDate)}`
                            : 'Fecha por confirmar'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          onClick={() => void createOrUpdateCardTarget()}
                          disabled={ensureCardTarget.isPending}
                        >
                          <Target className="size-3.5" />
                          Crear reserva para este pago
                        </Button>
                        <span className="text-[11px] text-subtle">
                          Reservado {formatCOP(0)} · Falta {formatCOP(summary.nextAmountCents)}
                        </span>
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-subtle">No hay una cuota pendiente por reservar.</p>
                  )}
                </div>
              ) : cardReserveProgress ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-sm font-medium">{cardReserveProgress.target.name}</p>
                    <p className="text-xs text-subtle">
                      {cardReserveProgress.target.dueDate
                        ? `Límite ${formatDateShort(cardReserveProgress.target.dueDate)}`
                        : 'Sin fecha límite'}
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <p className="text-subtle">Objetivo</p>
                      <p className="tabular font-medium">
                        {formatCOP(cardReserveProgress.target.targetAmountCents)}
                      </p>
                    </div>
                    <div>
                      <p className="text-subtle">Reservado</p>
                      <p className="tabular font-medium text-primary">
                        {formatCOP(cardReserveProgress.reservedCents)}
                      </p>
                    </div>
                    <div>
                      <p className="text-subtle">Falta por reservar</p>
                      <p className="tabular font-medium text-warning">
                        {formatCOP(cardReserveProgress.remainingCents)}
                      </p>
                    </div>
                  </div>
                  <Progress
                    value={cardReserveProgress.progressPct}
                    barClassName={
                      cardReserveProgress.remainingCents === 0 ? 'bg-income' : 'bg-primary'
                    }
                  />
                  {cardReserveProgress.remainingCents === 0 && (
                    <p className="rounded-xl border border-income/30 bg-income/10 px-3 py-2 text-xs font-medium text-income">
                      Pago
                      {cardReserveProgress.target.dueDate
                        ? ` de ${MONTH_LABELS[Number(cardReserveProgress.target.dueDate.slice(5, 7)) - 1].toLowerCase()}`
                        : ''}{' '}
                      completamente reservado.
                    </p>
                  )}
                  {cardReserveProgress.allocations.length > 0 && (
                    <ul className="space-y-1 rounded-xl border border-border bg-surface/50 p-2.5 text-[11px]">
                      {cardReserveProgress.allocations.map((allocation) => (
                        <li key={allocation.id} className="flex justify-between gap-2">
                          <span className="text-subtle">
                            {payPeriodLabel({
                              year: Number(allocation.periodMonth.slice(0, 4)),
                              month: Number(allocation.periodMonth.slice(5, 7)),
                              period: allocation.period,
                            })}
                          </span>
                          <span className="tabular font-medium">
                            {formatCOP(allocation.amountCents)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" onClick={() => setReserveAllocationOpen(true)}>
                      <Target className="size-3.5" />
                      {cardReserveProgress.remainingCents === 0
                        ? 'Editar quincenas'
                        : 'Asignar desde quincena'}
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setEditReserveTargetOpen(true)}
                    >
                      Editar reserva
                    </Button>
                    {reserveNeedsUpdate && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => void createOrUpdateCardTarget()}
                        disabled={ensureCardTarget.isPending}
                      >
                        Actualizar a cuota estimada
                      </Button>
                    )}
                  </div>
                  {reserveNeedsUpdate && summary && (
                    <p className="text-[11px] text-warning">
                      La cuota estimada ahora es {formatCOP(summary.nextAmountCents)}
                      {summary.nextDueDate ? ` con límite ${formatDateShort(summary.nextDueDate)}` : ''}.
                      Actualiza la reserva si cambió.
                    </p>
                  )}
                </div>
              ) : null}
            </CardContent>
          </Card>
            </TabsContent>

            <TabsContent value="compras">
          <Card>
            <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle>Compras</CardTitle>
                <CardDescription>
                  {cardPurchases.length} compras · capital {formatCOP(summary?.totalCapitalCents ?? 0)}
                </CardDescription>
              </div>
              <Button size="sm" onClick={openNewPurchase}>
                <Plus className="size-3.5" />
                Añadir compra
              </Button>
            </CardHeader>
            <CardContent>
              {cardPurchases.length === 0 ? (
                <EmptyState
                  icon={CreditCardIcon}
                  title="Sin compras registradas"
                  description="Registra las compras diferidas con su capital, cuotas y primer extracto cuando lo conozcas."
                  action={<Button size="sm" onClick={openNewPurchase}>Registrar compra</Button>}
                />
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {cardPurchases.map((purchase) => {
                    const rate = resolvePurchaseRate(purchase, cardRates)
                    const previewRows = rows.filter((row) => row.purchaseId === purchase.id)
                    const projectedPayment = previewRows[0]?.projectedPaymentCents ?? 0
                    return (
                      <div key={purchase.id} className="rounded-xl border border-border bg-surface/40 p-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold">{purchase.name}</p>
                            <p className="text-[11px] text-subtle">
                              {purchase.installments} cuotas · {rate ? `${rate.monthlyRate}% mensual` : 'sin tasa'}
                            </p>
                          </div>
                          <Badge variant="outline">Compra</Badge>
                        </div>
                        <div className="mt-2 grid grid-cols-3 gap-2 text-xs">
                          <div>
                            <p className="text-subtle">Capital</p>
                            <p className="tabular font-medium">{formatCOP(purchase.capitalCents)}</p>
                          </div>
                          <div>
                            <p className="text-subtle">Cuota estimada</p>
                            <p className="tabular font-medium">{formatCOP(projectedPayment)}</p>
                          </div>
                          <div>
                            <p className="text-subtle">Cuota banco</p>
                            <p className="tabular font-medium">
                              {purchase.bankInstallmentAmountCents
                                ? formatCOP(purchase.bankInstallmentAmountCents)
                                : '—'}
                            </p>
                          </div>
                        </div>
                        <p className="mt-2 text-[11px] text-subtle">
                          Primer extracto: {purchase.firstStatementDate ?? 'pendiente de confirmar'}
                          {' · '}
                          Compra: {purchase.purchaseDate ?? 'pendiente'}
                        </p>
                        {purchase.notes && (
                          <p className="mt-1 text-[11px] leading-relaxed text-muted">{purchase.notes}</p>
                        )}
                        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-2">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setActualsPurchase(purchase)}
                          >
                            Cuotas reales ({previewRows.filter((row) => row.actualTotalCents !== null).length}/{purchase.installments})
                          </Button>
                          <Button
                            variant="ghost"
                            size="iconSm"
                            aria-label="Editar compra"
                            onClick={() => {
                              setEditingPurchase(purchase)
                              setPurchaseDialogOpen(true)
                            }}
                          >
                            <Pencil className="size-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="iconSm"
                            aria-label="Eliminar compra"
                            className="text-expense hover:bg-expense/10"
                            onClick={() => setDeletingPurchase(purchase)}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>
            </TabsContent>

            <TabsContent value="cuotas">
          <Card>
            <CardHeader>
              <CardTitle>Cuotas estimadas</CardTitle>
              <CardDescription>
                Proyección por ciclo con las tasas registradas. La cuota real del extracto prevalece.
              </CardDescription>
            </CardHeader>
            <CardContent className="px-0 pb-0">
              {cycles.length === 0 ? (
                <div className="px-5 py-8">
                  <EmptyState
                    icon={CalendarClock}
                    title="Sin cuotas proyectadas"
                    description="Añade compras y una tasa para calcular las cuotas."
                  />
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-5">Ciclo</TableHead>
                      <TableHead>Vence</TableHead>
                      <TableHead className="text-right">Cuota estimada</TableHead>
                      <TableHead className="text-right">Interés</TableHead>
                      <TableHead className="text-right">Capital</TableHead>
                      <TableHead className="text-right">Real facturado</TableHead>
                      <TableHead className="pr-5">Estado</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {cycles.map((cycle) => (
                      <TableRow key={cycle.cycle}>
                        <TableCell className="pl-5 font-medium">{cycle.cycle}</TableCell>
                        <TableCell className="text-muted">
                          {cycle.dueDate ? formatDateShort(cycle.dueDate) : 'Por confirmar'}
                        </TableCell>
                        <TableCell className="tabular text-right">{formatCOP(cycle.estimatedTotalCents)}</TableCell>
                        <TableCell className="tabular text-right text-muted">{formatCOP(cycle.estimatedInterestCents)}</TableCell>
                        <TableCell className="tabular text-right text-muted">{formatCOP(cycle.estimatedPrincipalCents)}</TableCell>
                        <TableCell className="tabular text-right">
                          {cycle.actualTotalCents > 0 ? formatCOP(cycle.actualTotalCents) : '—'}
                        </TableCell>
                        <TableCell className="pr-5">
                          <Badge variant={cycle.isFullyActual ? 'income' : cycle.actualTotalCents > 0 ? 'info' : 'outline'}>
                            {cycle.isFullyActual ? 'Real' : cycle.actualTotalCents > 0 ? 'Parcial' : 'Proyectada'}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
            </TabsContent>

            <TabsContent value="tasas">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader className="flex-row items-start justify-between gap-2">
                <div>
                  <CardTitle>Tasas e intereses</CardTitle>
                  <CardDescription>
                    Historial por vigencia. Interés estimado restante:{' '}
                    {formatCOP(summary?.estimatedInterestRemainingCents ?? 0)}.
                  </CardDescription>
                </div>
                <Button variant="secondary" size="sm" onClick={() => openEditRate(null)}>
                  <Percent className="size-3.5" />
                  Añadir tasa
                </Button>
              </CardHeader>
              <CardContent>
                {cardRates.length === 0 ? (
                  <EmptyState
                    icon={Percent}
                    title="Sin tasas registradas"
                    description="Sin tasa, las cuotas se proyectan sin interés."
                    action={<Button size="sm" onClick={() => openEditRate(null)}>Registrar tasa</Button>}
                  />
                ) : (
                  <div className="divide-y divide-border/70">
                    {cardRates.map((rate) => (
                      <div key={rate.id} className="flex items-center gap-2 py-2.5">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium">
                            {rate.monthlyRate}% mensual
                            {rate.annualEffectiveRate !== null
                              ? ` · ${rate.annualEffectiveRate}% E.A.`
                              : ''}
                          </p>
                          <p className="text-[11px] text-subtle">
                            Desde {rate.effectiveFrom}
                            {rate.source ? ` · ${rate.source}` : ''}
                          </p>
                        </div>
                        <Badge variant={rate.isConfirmed ? 'income' : 'warning'}>
                          {rate.isConfirmed ? 'Confirmada' : 'Estimada'}
                        </Badge>
                        <Button
                          variant="ghost"
                          size="iconSm"
                          aria-label="Editar tasa"
                          onClick={() => openEditRate(rate.id)}
                        >
                          <Pencil className="size-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Pagos realizados</CardTitle>
                <CardDescription>Salidas de efectivo que reducen el capital.</CardDescription>
              </CardHeader>
              <CardContent>
                {cardPayments.length === 0 ? (
                  <p className="py-6 text-center text-sm text-subtle">
                    Aún no hay pagos de tarjeta registrados.
                  </p>
                ) : (
                  <div className="divide-y divide-border/70">
                    {cardPayments.map((payment) => (
                      <div key={payment.id} className="flex items-center gap-2 py-2.5">
                        <div className="min-w-0 flex-1">
                          <p className="tabular text-sm font-medium">{formatCOP(payment.amountCents)}</p>
                          <p className="text-[11px] text-subtle">
                            {formatDateShort(payment.date)} · capital {formatCOP(payment.principalCents)} · interés{' '}
                            {formatCOP(payment.interestCents)}
                            {payment.accountId
                              ? ` · ${accountMap.get(payment.accountId)?.name ?? ''}`
                              : ''}
                          </p>
                        </div>
                        <Button
                          variant="ghost"
                          size="iconSm"
                          aria-label="Eliminar pago"
                          className="text-expense hover:bg-expense/10"
                          onClick={() => setDeletingPaymentId(payment.id)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
            </TabsContent>

            <TabsContent value="simulador">
          <Card>
            <CardHeader>
              <CardTitle>Simulador de abonos</CardTitle>
              <CardDescription>
                Compara abonos adicionales. Las condiciones del banco prevalecen.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-subtle">
                    Abono adicional mensual
                  </p>
                  <CurrencyField
                    id="scenario-extra"
                    value={extraMonthly}
                    onChange={setExtraMonthly}
                    placeholder="0"
                  />
                </div>
                <div>
                  <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-subtle">
                    Compra a priorizar (escenario C)
                  </p>
                  <Select value={activeTargetId} onValueChange={setTargetPurchaseId}>
                    <SelectTrigger aria-label="Compra a priorizar">
                      <SelectValue placeholder="Compra" />
                    </SelectTrigger>
                    <SelectContent>
                      {cardPurchases.map((purchase) => (
                        <SelectItem key={purchase.id} value={purchase.id}>
                          {purchase.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-subtle">
                    Límite mensual orientativo
                  </p>
                  <CurrencyField
                    id="scenario-limit"
                    value={monthlyLimit}
                    onChange={setMonthlyLimit}
                    placeholder="200.000"
                  />
                </div>
              </div>

              {scenarios.length === 0 ? (
                <p className="py-6 text-center text-sm text-subtle">
                  No hay capital pendiente para simular.
                </p>
              ) : (
                <div className="overflow-hidden rounded-xl border border-border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="pl-4">Escenario</TableHead>
                        <TableHead className="text-right">Meses</TableHead>
                        <TableHead className="text-right">Primer pago</TableHead>
                        <TableHead className="text-right">Interés total</TableHead>
                        <TableHead className="text-right">Ahorro vs. A</TableHead>
                        <TableHead className="pr-4">Termina</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {scenarios.map((scenario) => {
                        const overLimit = scenario.firstMonthOutflowCents > spendingLimit && spendingLimit > 0
                        return (
                          <TableRow key={scenario.strategy}>
                            <TableCell className="pl-4">
                              <p className="text-sm font-medium">{scenario.label}</p>
                              {overLimit && (
                                <p className="text-[10px] text-warning">
                                  Supera tu límite mensual
                                </p>
                              )}
                            </TableCell>
                            <TableCell className="tabular text-right">
                              {scenario.completed ? scenario.months : '600+'}
                            </TableCell>
                            <TableCell className="tabular text-right">
                              {formatCOP(scenario.firstMonthOutflowCents)}
                            </TableCell>
                            <TableCell className="tabular text-right text-muted">
                              {formatCOP(scenario.totalInterestCents)}
                            </TableCell>
                            <TableCell
                              className={cn(
                                'tabular text-right',
                                scenario.savingsVsBaseCents > 0 ? 'text-income' : 'text-muted',
                              )}
                            >
                              {scenario.savingsVsBaseCents > 0
                                ? formatCOP(scenario.savingsVsBaseCents)
                                : '—'}
                            </TableCell>
                            <TableCell className="pr-4 text-xs text-muted">
                              {scenario.completed ? completionLabel(scenario.months) : 'No termina en 600 meses'}
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}

              {parseAmountOrZero(extraMonthly) === 0 && (
                <p className="text-[11px] text-subtle">
                  Ingresa un abono adicional para comparar B, C y D contra el escenario base.
                  {baseScenario ? ` La cuota base proyectada es ${formatCOP(baseScenario.firstMonthOutflowCents)}.` : ''}
                </p>
              )}
              <p className="text-[11px] leading-relaxed text-subtle">
                El límite es orientativo. Revisa tu liquidez quincenal antes de decidir.
              </p>
            </CardContent>
          </Card>
            </TabsContent>
          </Tabs>
        </div>
      )}

      {card && cardReserveTarget && (
        <>
          <ReserveAllocationDialog
            open={reserveAllocationOpen}
            onOpenChange={setReserveAllocationOpen}
            target={cardReserveTarget}
            allocations={reserveAllocations}
          />
          <ReserveTargetDialog
            open={editReserveTargetOpen}
            onOpenChange={setEditReserveTargetOpen}
            target={cardReserveTarget}
          />
        </>
      )}

      <CreditCardDialog
        open={cardDialogOpen}
        onOpenChange={setCardDialogOpen}
        card={editingCard}
      />

      {card && (
        <CardRateDialog
          open={rateDialogOpen}
          onOpenChange={setRateDialogOpen}
          cardId={card.id}
          rate={cardRates.find((rate) => rate.id === editingRateId) ?? null}
        />
      )}

      {card && (
        <PurchaseDialog
          open={purchaseDialogOpen}
          onOpenChange={setPurchaseDialogOpen}
          cardId={card.id}
          purchase={editingPurchase}
          rates={cardRates}
        />
      )}

      <CardPaymentDialog
        open={paymentDialogOpen}
        onOpenChange={setPaymentDialogOpen}
        card={card}
        outstandingCents={outstanding}
      />

      <PurchaseActualsDialog
        open={actualsPurchase !== null}
        onOpenChange={(open) => !open && setActualsPurchase(null)}
        purchase={actualsPurchase}
        rows={rows}
        actuals={cardActuals}
        onEdit={openActual}
      />

      <CardActualDialog
        open={actualRow !== null}
        onOpenChange={(open) => {
          if (!open) {
            setActualRow(null)
            setEditingActual(null)
          }
        }}
        row={actualRow}
        actual={editingActual}
      />

      <ConfirmDialog
        open={deletingPurchase !== null}
        onOpenChange={(open) => !open && setDeletingPurchase(null)}
        title="Eliminar compra"
        description={`Se eliminará "${deletingPurchase?.name ?? ''}" y sus cuotas reales registradas. No borra pagos de tarjeta ya hechos.`}
        confirmLabel="Eliminar compra"
        isPending={deletePurchase.isPending}
        onConfirm={() => {
          if (!deletingPurchase) return
          deletePurchase.mutate(deletingPurchase.id, {
            onSuccess: () => {
              toast.success('Compra eliminada.')
              setDeletingPurchase(null)
            },
            onError: (mutationError) => toast.error(toErrorMessage(mutationError)),
          })
        }}
      />

      <ConfirmDialog
        open={deletingPaymentId !== null}
        onOpenChange={(open) => !open && setDeletingPaymentId(null)}
        title="Eliminar pago de tarjeta"
        description="Se eliminará el pago y su gasto asociado. El capital pendiente se recalculará."
        confirmLabel="Eliminar pago"
        isPending={deletePayment.isPending}
        onConfirm={() => {
          if (!deletingPaymentId) return
          deletePayment.mutate(deletingPaymentId, {
            onSuccess: () => {
              toast.success('Pago eliminado.')
              setDeletingPaymentId(null)
            },
            onError: (mutationError) => toast.error(toErrorMessage(mutationError)),
          })
        }}
      />
    </>
  )
}
