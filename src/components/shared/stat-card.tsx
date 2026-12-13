import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { TrendingDown, TrendingUp } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/progress'
import { cn } from '@/lib/utils'

type Tone = 'default' | 'income' | 'expense' | 'savings' | 'warning' | 'info'

const ICON_TONES: Record<Tone, string> = {
  default: 'bg-elevated text-muted',
  income: 'bg-income/10 text-income',
  expense: 'bg-expense/10 text-expense',
  savings: 'bg-primary/10 text-primary',
  warning: 'bg-warning/10 text-warning',
  info: 'bg-info/10 text-info',
}

export function StatCard({
  label,
  value,
  icon: Icon,
  tone = 'default',
  hint,
  trend,
  invertTrend = false,
  loading = false,
  className,
}: {
  label: string
  value: string
  icon: LucideIcon
  tone?: Tone
  hint?: ReactNode
  trend?: number | null
  invertTrend?: boolean
  loading?: boolean
  className?: string
}) {
  const trendIsGood = trend === null || trend === undefined ? null : trend >= 0 !== invertTrend
  const TrendIcon = trend !== null && trend !== undefined && trend < 0 ? TrendingDown : TrendingUp

  return (
    <Card className={cn('p-4 sm:p-5', className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-subtle">{label}</p>
          {loading ? (
            <Skeleton className="mt-2.5 h-7 w-28" />
          ) : (
            <p className="mt-1.5 break-words text-lg font-semibold leading-tight tracking-tight sm:text-xl lg:text-2xl">
              {value}
            </p>
          )}
        </div>
        <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl', ICON_TONES[tone])}>
          <Icon className="size-[18px]" />
        </span>
      </div>
      {(hint || (trend !== undefined && trend !== null)) && (
        <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-subtle">
          {trend !== undefined && trend !== null && (
            <span
              className={cn(
                'inline-flex items-center gap-1 font-medium',
                trendIsGood ? 'text-income' : 'text-expense',
              )}
            >
              <TrendIcon className="size-3.5" />
              {Math.abs(trend).toLocaleString('es-CO', { maximumFractionDigits: 1 })}%
            </span>
          )}
          {hint}
        </div>
      )}
    </Card>
  )
}
