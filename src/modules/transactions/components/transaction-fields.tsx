import { Controller, type UseFormReturn } from 'react-hook-form'
import { AccountSelect, CategorySelect } from '@/components/shared/entity-selects'
import { CurrencyField, DateField, FormField } from '@/components/shared/form-fields'
import { Input, Textarea } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'
import type { Account, Category } from '@/types/domain'
import type { TransactionFormValues } from '../schemas'

export function TransactionFields({
  form,
  type,
  categories,
  accounts,
  compact = false,
  includeInactiveOptions = false,
  lockDate = false,
}: {
  form: UseFormReturn<TransactionFormValues>
  type: 'income' | 'expense'
  categories: readonly Category[]
  accounts: readonly Account[]
  compact?: boolean
  includeInactiveOptions?: boolean
  lockDate?: boolean
}) {
  const { errors } = form.formState

  return (
    <div className="space-y-4">
      <div className={compact ? 'space-y-4' : 'grid gap-4 sm:grid-cols-2'}>
        <FormField label="Valor" htmlFor="transaction-amount" error={errors.amount?.message}>
          <Controller
            control={form.control}
            name="amount"
            render={({ field }) => (
              <CurrencyField
                id="transaction-amount"
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                invalid={Boolean(errors.amount)}
                autoFocus={compact}
                placeholder="0"
              />
            )}
          />
        </FormField>

        <FormField
          label="Fecha"
          htmlFor="transaction-date"
          error={errors.date?.message}
          hint={
            lockDate
              ? 'La fecha de una obligación recurrente no se modifica aquí para evitar duplicados.'
              : undefined
          }
        >
          <Controller
            control={form.control}
            name="date"
            render={({ field }) => (
              <DateField
                id="transaction-date"
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                invalid={Boolean(errors.date)}
                disabled={lockDate}
              />
            )}
          />
        </FormField>
      </div>

      <FormField
        label={type === 'income' ? 'Nombre del ingreso' : 'Nombre del gasto'}
        htmlFor="transaction-name"
        error={errors.name?.message}
      >
        <Controller
          control={form.control}
          name="name"
          render={({ field }) => (
            <Input
              id="transaction-name"
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              placeholder={type === 'income' ? 'Salario, freelance…' : 'Mercado, arriendo…'}
              aria-invalid={Boolean(errors.name) || undefined}
            />
          )}
        />
      </FormField>

      <div className={compact ? 'space-y-4' : 'grid gap-4 sm:grid-cols-2'}>
        <FormField label="Categoría" htmlFor="transaction-category" error={errors.categoryId?.message}>
          <Controller
            control={form.control}
            name="categoryId"
            render={({ field }) => (
              <CategorySelect
                id="transaction-category"
                value={field.value}
                onChange={field.onChange}
                categories={categories}
                kind={type}
                includeInactive={includeInactiveOptions}
                ariaLabel="Categoría del movimiento"
              />
            )}
          />
        </FormField>

        <FormField
          label={type === 'income' ? 'Cuenta de destino' : 'Cuenta de pago'}
          htmlFor="transaction-account"
          error={errors.accountId?.message}
        >
          <Controller
            control={form.control}
            name="accountId"
            render={({ field }) => (
              <AccountSelect
                id="transaction-account"
                value={field.value}
                onChange={field.onChange}
                accounts={accounts}
                includeInactive={includeInactiveOptions}
                ariaLabel="Cuenta del movimiento"
              />
            )}
          />
        </FormField>
      </div>

      {!compact && (
        <>
          <div className={type === 'expense' ? 'grid gap-4 sm:grid-cols-3' : 'grid gap-4 sm:grid-cols-2'}>
            <FormField
              label={type === 'income' ? 'Estado del ingreso' : 'Estado del gasto'}
              htmlFor="transaction-status"
              error={errors.status?.message}
            >
              <Controller
                control={form.control}
                name="status"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="transaction-status">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {type === 'income' ? (
                        <>
                          <SelectItem value="settled">Recibido</SelectItem>
                          <SelectItem value="pending">Esperado</SelectItem>
                        </>
                      ) : (
                        <>
                          <SelectItem value="settled">Pagado</SelectItem>
                          <SelectItem value="pending">Pendiente de pago</SelectItem>
                        </>
                      )}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>

            <FormField
              label="Quincena responsable"
              htmlFor="transaction-period"
              error={errors.payPeriod?.message}
              hint="Define de qué pago sale el dinero."
            >
              <Controller
                control={form.control}
                name="payPeriod"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="transaction-period">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="mid">Quincena del 15</SelectItem>
                      <SelectItem value="end">Fin de mes</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>

            {type === 'expense' && (
              <FormField label="Tipo de gasto" error={errors.expenseKind?.message}>
                <Controller
                  control={form.control}
                  name="expenseKind"
                  render={({ field }) => (
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          { value: 'variable', label: 'Variable' },
                          { value: 'fixed', label: 'Fijo' },
                        ] as const
                      ).map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          onClick={() => field.onChange(option.value)}
                          aria-pressed={field.value === option.value}
                          className={cn(
                            'h-10 rounded-xl border text-sm font-medium transition-colors',
                            field.value === option.value
                              ? 'border-primary/50 bg-primary/10 text-primary'
                              : 'border-border bg-surface text-muted hover:border-border-strong hover:text-foreground',
                          )}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  )}
                />
              </FormField>
            )}
          </div>

          <FormField label="Descripción (opcional)" htmlFor="transaction-description">
            <Controller
              control={form.control}
              name="description"
              render={({ field }) => (
                <Textarea
                  id="transaction-description"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  placeholder="Detalle adicional del movimiento"
                  maxLength={500}
                />
              )}
            />
          </FormField>
        </>
      )}
    </div>
  )
}
