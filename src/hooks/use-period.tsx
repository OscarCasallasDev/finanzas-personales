import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { addMonthsToPeriod, currentPeriod, isSamePeriod } from '@/lib/dates'
import type { Period } from '@/types/domain'

const STORAGE_KEY = 'finanzas-periodo'

type PeriodContextValue = {
  period: Period
  setPeriod: (period: Period) => void
  setYear: (year: number) => void
  setMonth: (month: number) => void
  shiftPeriod: (delta: number) => void
  resetToCurrent: () => void
}

const PeriodContext = createContext<PeriodContextValue | null>(null)

function isValidPeriod(value: unknown): value is Period {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as { year?: unknown; month?: unknown }
  return (
    typeof candidate.year === 'number' &&
    Number.isInteger(candidate.year) &&
    candidate.year >= 2000 &&
    candidate.year <= 2100 &&
    typeof candidate.month === 'number' &&
    Number.isInteger(candidate.month) &&
    candidate.month >= 1 &&
    candidate.month <= 12
  )
}

function readStoredPeriod(): Period {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed: unknown = JSON.parse(raw)
      if (isValidPeriod(parsed)) return parsed
    }
  } catch {
    // Almacenamiento no disponible: se usa el período actual.
  }
  return currentPeriod()
}

export function PeriodProvider({ children }: { children: ReactNode }) {
  const [period, setPeriodState] = useState<Period>(readStoredPeriod)

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(period))
    } catch {
      // Ignorar fallos de almacenamiento (modo privado/cuota).
    }
  }, [period])

  const setPeriod = useCallback((next: Period) => {
    setPeriodState((current) => (isSamePeriod(current, next) ? current : next))
  }, [])

  const setYear = useCallback((year: number) => {
    setPeriodState((current) => ({ ...current, year }))
  }, [])

  const setMonth = useCallback((month: number) => {
    setPeriodState((current) => ({ ...current, month }))
  }, [])

  const shiftPeriod = useCallback((delta: number) => {
    setPeriodState((current) => addMonthsToPeriod(current, delta))
  }, [])

  const resetToCurrent = useCallback(() => setPeriodState(currentPeriod()), [])

  const value = useMemo(
    () => ({ period, setPeriod, setYear, setMonth, shiftPeriod, resetToCurrent }),
    [period, setPeriod, setYear, setMonth, shiftPeriod, resetToCurrent],
  )

  return <PeriodContext.Provider value={value}>{children}</PeriodContext.Provider>
}

export function usePeriod(): PeriodContextValue {
  const context = useContext(PeriodContext)
  if (!context) throw new Error('usePeriod debe usarse dentro de PeriodProvider.')
  return context
}
