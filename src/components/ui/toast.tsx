import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import { cn } from '@/lib/utils'

type ToastVariant = 'success' | 'error' | 'info'

type ToastItem = {
  id: number
  message: string
  variant: ToastVariant
}

type ToastApi = {
  success: (message: string) => void
  error: (message: string) => void
  info: (message: string) => void
}

const ToastContext = createContext<ToastApi | null>(null)

const VARIANT_STYLES: Record<ToastVariant, string> = {
  success: 'border-primary/30 text-foreground',
  error: 'border-expense/40 text-foreground',
  info: 'border-info/30 text-foreground',
}

const VARIANT_ICONS = {
  success: CheckCircle2,
  error: AlertCircle,
  info: Info,
} as const

const ICON_COLORS: Record<ToastVariant, string> = {
  success: 'text-primary',
  error: 'text-expense',
  info: 'text-info',
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const counter = useRef(0)
  const timers = useRef<number[]>([])

  useEffect(() => {
    const activeTimers = timers.current
    return () => {
      activeTimers.forEach((timer) => window.clearTimeout(timer))
    }
  }, [])

  const remove = useCallback((id: number) => {
    setItems((list) => list.filter((item) => item.id !== id))
  }, [])

  const push = useCallback(
    (message: string, variant: ToastVariant) => {
      counter.current += 1
      const id = counter.current
      setItems((list) => [...list.slice(-3), { id, message, variant }])
      const timer = window.setTimeout(() => remove(id), variant === 'error' ? 7000 : 4000)
      timers.current.push(timer)
    },
    [remove],
  )

  const api = useMemo<ToastApi>(
    () => ({
      success: (message) => push(message, 'success'),
      error: (message) => push(message, 'error'),
      info: (message) => push(message, 'info'),
    }),
    [push],
  )

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        role="status"
        className="pointer-events-none fixed inset-x-4 bottom-24 z-[120] flex flex-col items-center gap-2 sm:inset-x-auto sm:bottom-6 sm:right-6 sm:items-end"
      >
        {items.map((item) => {
          const Icon = VARIANT_ICONS[item.variant]
          return (
            <div
              key={item.id}
              className={cn(
                'pointer-events-auto flex w-full max-w-sm items-start gap-2.5 rounded-xl border bg-elevated/95 px-3.5 py-3 text-sm shadow-2xl backdrop-blur',
                VARIANT_STYLES[item.variant],
              )}
            >
              <Icon className={cn('mt-0.5 size-4 shrink-0', ICON_COLORS[item.variant])} />
              <p className="flex-1 leading-snug">{item.message}</p>
              <button
                type="button"
                onClick={() => remove(item.id)}
                className="rounded p-0.5 text-subtle transition-colors hover:text-foreground"
                aria-label="Cerrar notificación"
              >
                <X className="size-3.5" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast(): ToastApi {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast debe usarse dentro de ToastProvider.')
  return context
}
