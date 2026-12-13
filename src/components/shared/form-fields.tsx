import type { ReactNode } from 'react'
import { Input, FieldError, Label } from '@/components/ui/input'
import { formatAmountInput } from '@/lib/money'
import { cn } from '@/lib/utils'

export function FormField({
  label,
  htmlFor,
  error,
  hint,
  className,
  children,
}: {
  label: string
  htmlFor?: string
  error?: string
  hint?: string
  className?: string
  children: ReactNode
}) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && !error && <p className="text-[11px] leading-snug text-subtle">{hint}</p>}
      <FieldError message={error} />
    </div>
  )
}

export function CurrencyField({
  id,
  name,
  value,
  onChange,
  onBlur,
  placeholder = '0',
  invalid = false,
  disabled = false,
  autoFocus = false,
}: {
  id?: string
  name?: string
  value: string
  onChange: (value: string) => void
  onBlur?: () => void
  placeholder?: string
  invalid?: boolean
  disabled?: boolean
  autoFocus?: boolean
}) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-subtle">
        $
      </span>
      <Input
        id={id}
        name={name}
        value={value}
        onChange={(event) => onChange(formatAmountInput(event.target.value))}
        onBlur={onBlur}
        placeholder={placeholder}
        inputMode="decimal"
        autoComplete="off"
        autoFocus={autoFocus}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        className="pl-7 text-base font-medium tabular"
      />
    </div>
  )
}

export function DateField({
  id,
  value,
  onChange,
  onBlur,
  disabled = false,
  invalid = false,
}: {
  id?: string
  value: string
  onChange: (value: string) => void
  onBlur?: () => void
  disabled?: boolean
  invalid?: boolean
}) {
  return (
    <Input
      id={id}
      type="date"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onBlur={onBlur}
      disabled={disabled}
      aria-invalid={invalid || undefined}
      className="[color-scheme:dark]"
    />
  )
}
