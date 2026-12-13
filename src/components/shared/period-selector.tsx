import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { usePeriod } from '@/hooks/use-period'
import { MONTH_LABELS, availableYears, isSamePeriod, currentPeriod } from '@/lib/dates'
import { cn } from '@/lib/utils'

export function PeriodSelector({
  className,
  yearOnly = false,
}: {
  className?: string
  yearOnly?: boolean
}) {
  const { period, setMonth, setYear, shiftPeriod, resetToCurrent } = usePeriod()
  const current = currentPeriod()
  const years = Array.from(
    new Set([...availableYears(5, 4), period.year, current.year]),
  ).sort((a, b) => b - a)

  return (
    <div
      className={cn(
        'flex items-center gap-1.5 rounded-xl border border-border bg-surface/70 p-1',
        className,
      )}
    >
      {!yearOnly && (
        <Button
          variant="ghost"
          size="iconSm"
          onClick={() => shiftPeriod(-1)}
          aria-label="Mes anterior"
        >
          <ChevronLeft className="size-4" />
        </Button>
      )}

      {!yearOnly && (
        <Select value={String(period.month)} onValueChange={(value) => setMonth(Number(value))}>
          <SelectTrigger
            className="h-8 w-[124px] border-transparent bg-transparent shadow-none hover:bg-card"
            aria-label="Mes"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {MONTH_LABELS.map((label, index) => (
              <SelectItem key={label} value={String(index + 1)}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      <Select value={String(period.year)} onValueChange={(value) => setYear(Number(value))}>
        <SelectTrigger
          className="h-8 w-[86px] border-transparent bg-transparent shadow-none hover:bg-card"
          aria-label="Año"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="max-h-64">
          {years.map((year) => (
            <SelectItem key={year} value={String(year)}>
              {year}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {!yearOnly && (
        <Button
          variant="ghost"
          size="iconSm"
          onClick={() => shiftPeriod(1)}
          aria-label="Mes siguiente"
        >
          <ChevronRight className="size-4" />
        </Button>
      )}

      <Button
        variant="ghost"
        size="iconSm"
        onClick={resetToCurrent}
        aria-label="Ir al mes actual"
        title={isSamePeriod(period, current) ? 'Estás en el período actual' : 'Ir al período actual'}
        disabled={isSamePeriod(period, current)}
      >
        <CalendarDays className="size-4" />
      </Button>
    </div>
  )
}
