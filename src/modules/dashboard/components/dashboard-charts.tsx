import type { ReactNode } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  EXPENSE_COLOR,
  INCOME_COLOR,
  SAVINGS_COLOR,
  chartAxisProps,
  chartTooltipProps,
  compactMoneyTick,
  formatTooltipMoney,
} from '@/lib/chart'
import { formatCOP, formatPercent } from '@/lib/money'
import { cn } from '@/lib/utils'
import type { CategoryTotal, MonthPoint } from '@/types/domain'

function ChartEmpty({ message }: { message: string }) {
  return (
    <div className="flex h-[248px] items-center justify-center px-6 text-center text-sm text-subtle">
      {message}
    </div>
  )
}

function ChartLegend({ items }: { items: Array<{ label: string; color: string }> }) {
  return (
    <div className="flex flex-wrap items-center gap-4 text-xs text-muted">
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full" style={{ backgroundColor: item.color }} />
          {item.label}
        </span>
      ))}
    </div>
  )
}

export function IncomeExpenseChart({ data }: { data: MonthPoint[] }) {
  const hasData = data.some((point) => point.incomeCents > 0 || point.expenseCents > 0)
  if (!hasData) return <ChartEmpty message="Registra ingresos o gastos para ver la comparación mensual." />

  return (
    <div className="space-y-3">
      <ChartLegend
        items={[
          { label: 'Ingresos', color: INCOME_COLOR },
          { label: 'Gastos', color: EXPENSE_COLOR },
        ]}
      />
      <div className="h-[248px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barGap={4}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1c2a44" vertical={false} />
            <XAxis dataKey="label" {...chartAxisProps} interval={0} />
            <YAxis {...chartAxisProps} width={54} tickFormatter={compactMoneyTick} />
            <Tooltip
              {...chartTooltipProps}
              formatter={(value) => formatTooltipMoney(value)}
            />
            <Bar dataKey="incomeCents" name="Ingresos" fill={INCOME_COLOR} radius={[4, 4, 0, 0]} maxBarSize={16} />
            <Bar dataKey="expenseCents" name="Gastos" fill={EXPENSE_COLOR} radius={[4, 4, 0, 0]} maxBarSize={16} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

export function ExpenseCategoryChart({ data }: { data: CategoryTotal[] }) {
  if (data.length === 0) {
    return <ChartEmpty message="Aún no hay gastos pagados en el período seleccionado." />
  }

  const top = data.slice(0, 5)
  const rest = data.slice(5)
  const restTotal = rest.reduce((total, item) => total + item.amountCents, 0)
  const restShare = rest.reduce((total, item) => total + item.sharePct, 0)
  const chartData = [
    ...top,
    ...(restTotal > 0
      ? [
          {
            categoryId: null,
            name: 'Otras',
            color: '#475569',
            amountCents: restTotal,
            sharePct: restShare,
          },
        ]
      : []),
  ]

  return (
    <div className="grid gap-3 sm:grid-cols-[170px_1fr] sm:items-center">
      <div className="h-[190px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} layout="vertical" margin={{ top: 0, right: 4, left: 0, bottom: 0 }}>
            <XAxis type="number" hide />
            <YAxis type="category" dataKey="name" hide />
            <Tooltip {...chartTooltipProps} formatter={(value) => formatTooltipMoney(value)} />
            <Bar dataKey="amountCents" name="Gasto" radius={[0, 6, 6, 0]} maxBarSize={22}>
              {chartData.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <ul className="space-y-2">
        {chartData.map((item) => (
          <li key={item.name} className="flex items-center gap-2.5 text-xs">
            <span
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: item.color }}
            />
            <span className="min-w-0 flex-1 truncate text-muted">{item.name}</span>
            <span className="tabular font-medium">{formatCOP(item.amountCents)}</span>
            <span className="w-10 text-right tabular text-subtle">{formatPercent(item.sharePct)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function ChartShell({
  children,
  height = 240,
}: {
  children: ReactNode
  height?: number
}) {
  return (
    <div style={{ height }} className="w-full">
      {children}
    </div>
  )
}

export function MonthlyEvolutionChart({ data }: { data: MonthPoint[] }) {
  const hasData = data.some((point) => point.incomeCents > 0 || point.expenseCents > 0)
  if (!hasData) {
    return <ChartEmpty message="La evolución del balance aparecerá cuando registres movimientos." />
  }

  return (
    <ChartShell>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 10, right: 6, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1c2a44" vertical={false} />
          <XAxis dataKey="label" {...chartAxisProps} interval={0} />
          <YAxis {...chartAxisProps} width={54} tickFormatter={compactMoneyTick} />
          <ReferenceLine y={0} stroke="#334155" />
          <Tooltip {...chartTooltipProps} formatter={(value) => formatTooltipMoney(value)} />
          <Line
            type="monotone"
            dataKey="balanceCents"
            name="Balance"
            stroke={INCOME_COLOR}
            strokeWidth={2.4}
            dot={false}
            activeDot={{ r: 4, strokeWidth: 0 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </ChartShell>
  )
}

export function SavingsEvolutionChart({ data }: { data: MonthPoint[] }) {
  const hasData = data.some((point) => point.savingsCents > 0)
  if (!hasData) {
    return <ChartEmpty message="Registra aportes a tus metas para ver la evolución del ahorro." />
  }

  return (
    <ChartShell>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 6, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="savingsGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={SAVINGS_COLOR} stopOpacity={0.35} />
              <stop offset="100%" stopColor={SAVINGS_COLOR} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#1c2a44" vertical={false} />
          <XAxis dataKey="label" {...chartAxisProps} interval={0} />
          <YAxis {...chartAxisProps} width={54} tickFormatter={compactMoneyTick} />
          <Tooltip {...chartTooltipProps} formatter={(value) => formatTooltipMoney(value)} />
          <Area
            type="monotone"
            dataKey="savingsCents"
            name="Ahorro"
            stroke={SAVINGS_COLOR}
            strokeWidth={2.2}
            fill="url(#savingsGradient)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </ChartShell>
  )
}

export function ChartCardBadge({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn('rounded-full border border-border bg-surface px-2 py-0.5 text-[11px] text-subtle', className)}>
      {children}
    </span>
  )
}
