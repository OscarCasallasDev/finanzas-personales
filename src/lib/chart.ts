import { formatCompactCOP } from '@/lib/money'

export const CHART_COLORS = [
  '#34e0a1',
  '#60a5fa',
  '#fbbf24',
  '#f472b6',
  '#a78bfa',
  '#22d3ee',
  '#fb7185',
  '#a3e635',
  '#f97316',
  '#94a3b8',
]

export const INCOME_COLOR = '#34d399'
export const EXPENSE_COLOR = '#fb7185'
export const SAVINGS_COLOR = '#a78bfa'

export const chartTooltipStyle = {
  backgroundColor: '#0e1728',
  border: '1px solid #2a3d61',
  borderRadius: '12px',
  boxShadow: '0 18px 40px -20px rgba(0,0,0,0.9)',
  color: '#eef3fb',
  fontSize: '12px',
}

export const chartTooltipProps = {
  contentStyle: chartTooltipStyle,
  labelStyle: { color: '#93a4c0', marginBottom: 4, fontSize: 12 },
  itemStyle: { color: '#eef3fb', fontSize: 12 },
  cursor: { fill: 'rgba(255,255,255,0.04)' },
}

export const chartAxisProps = {
  tickLine: false,
  axisLine: false,
  tick: { fill: '#7f92b1', fontSize: 11 },
}

export function compactMoneyTick(value: number): string {
  return formatCompactCOP(value)
}

export function formatTooltipMoney(value: unknown): string {
  const numeric = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(numeric) ? formatCompactCOP(numeric) : '—'
}
