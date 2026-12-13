import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { ACCOUNT_TYPE_LABELS } from '@/lib/labels'
import { cn } from '@/lib/utils'
import type { Account, Category } from '@/types/domain'

export function AccountSelect({
  value,
  onChange,
  accounts,
  id,
  placeholder = 'Selecciona una cuenta',
  includeInactive = false,
  disabled = false,
  className,
  ariaLabel = 'Cuenta',
  allowNone = false,
  noneLabel = 'Sin cuenta',
}: {
  value: string
  onChange: (value: string) => void
  accounts: readonly Account[]
  id?: string
  placeholder?: string
  includeInactive?: boolean
  disabled?: boolean
  className?: string
  ariaLabel?: string
  allowNone?: boolean
  noneLabel?: string
}) {
  const options = accounts.filter((account) => includeInactive || account.isActive)

  return (
    <Select
      value={value || (allowNone ? 'none' : undefined)}
      onValueChange={(next) => onChange(next === 'none' ? '' : next)}
      disabled={disabled}
    >
      <SelectTrigger id={id} aria-label={ariaLabel} className={cn(className)}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {allowNone && <SelectItem value="none">{noneLabel}</SelectItem>}
        {options.length === 0 && (
          <SelectItem value="__empty" disabled>
            No hay cuentas disponibles
          </SelectItem>
        )}
        {options.map((account) => (
          <SelectItem key={account.id} value={account.id}>
            <span className="flex items-center gap-2">
              <span className="text-foreground">{account.name}</span>
              <span className="text-[11px] text-subtle">
                {ACCOUNT_TYPE_LABELS[account.type]}
              </span>
              {!account.isActive && (
                <span className="text-[10px] text-warning">archivada</span>
              )}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function CategorySelect({
  value,
  onChange,
  categories,
  kind,
  id,
  placeholder = 'Selecciona una categoría',
  includeInactive = false,
  disabled = false,
  className,
  ariaLabel = 'Categoría',
}: {
  value: string
  onChange: (value: string) => void
  categories: readonly Category[]
  kind?: 'income' | 'expense'
  id?: string
  placeholder?: string
  includeInactive?: boolean
  disabled?: boolean
  className?: string
  ariaLabel?: string
}) {
  const options = categories.filter(
    (category) =>
      (!kind || category.kind === kind) && (includeInactive || category.isActive),
  )

  return (
    <Select value={value || undefined} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger id={id} aria-label={ariaLabel} className={cn(className)}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.length === 0 && (
          <SelectItem value="__empty" disabled>
            No hay categorías disponibles
          </SelectItem>
        )}
        {options.map((category) => (
          <SelectItem key={category.id} value={category.id}>
            <span className="flex items-center gap-2">
              <span
                aria-hidden
                className="size-2 rounded-full"
                style={{ backgroundColor: category.color }}
              />
              {category.name}
              {!category.isActive && (
                <span className="text-[10px] text-warning">archivada</span>
              )}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function CategoryDot({ color, className }: { color: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn('inline-block size-2 shrink-0 rounded-full', className)}
      style={{ backgroundColor: color }}
    />
  )
}
