import { useEffect } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm } from 'react-hook-form'
import { Loader2 } from 'lucide-react'
import { FormField } from '@/components/shared/form-fields'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/components/ui/toast'
import { useCreateCategory, useUpdateCategory } from '@/hooks/use-categories'
import { BUCKET_LABELS } from '@/lib/labels'
import { toErrorMessage } from '@/lib/utils'
import { cn } from '@/lib/utils'
import type { Category } from '@/types/domain'
import type { BudgetBucket, CategoryKind } from '@/types/database'
import { categoryFormSchema, type CategoryFormValues } from '../schemas'

const COLORS = [
  '#34d399',
  '#22d3ee',
  '#60a5fa',
  '#a78bfa',
  '#f472b6',
  '#fb7185',
  '#fbbf24',
  '#f97316',
  '#a3e635',
  '#94a3b8',
]

function buildDefaults(
  category?: Category | null,
  defaultKind: CategoryKind = 'expense',
): CategoryFormValues {
  return {
    name: category?.name ?? '',
    kind: category?.kind ?? defaultKind,
    bucket:
      category?.bucket === 'needs' || category?.bucket === 'wants' ? category.bucket : 'wants',
    color: category?.color ?? COLORS[0],
  }
}

export function CategoryDialog({
  open,
  onOpenChange,
  category,
  defaultKind = 'expense',
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  category?: Category | null
  defaultKind?: CategoryKind
}) {
  const toast = useToast()
  const createMutation = useCreateCategory()
  const updateMutation = useUpdateCategory()
  const isPending = createMutation.isPending || updateMutation.isPending

  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: buildDefaults(category, defaultKind),
  })

  useEffect(() => {
    if (!open) return
    form.reset(buildDefaults(category, defaultKind))
  }, [open, category, defaultKind, form])

  const kind = form.watch('kind')

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      if (category) {
        await updateMutation.mutateAsync({
          id: category.id,
          input: {
            name: values.name,
            bucket: values.kind === 'expense' ? (values.bucket ?? 'wants') : null,
            color: values.color,
          },
        })
        toast.success('Categoría actualizada.')
      } else {
        await createMutation.mutateAsync({
          name: values.name,
          kind: values.kind,
          bucket: values.kind === 'expense' ? (values.bucket ?? 'wants') : null,
          color: values.color,
        })
        toast.success('Categoría creada.')
      }
      onOpenChange(false)
    } catch (error) {
      toast.error(toErrorMessage(error))
    }
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{category ? 'Editar categoría' : 'Nueva categoría'}</DialogTitle>
          <DialogDescription>
            Las categorías se archivan, no se eliminan: los movimientos históricos conservan su
            categoría.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <FormField label="Nombre" htmlFor="category-name" error={form.formState.errors.name?.message}>
            <Controller
              control={form.control}
              name="name"
              render={({ field }) => (
                <Input
                  id="category-name"
                  value={field.value}
                  onChange={field.onChange}
                  placeholder="Ej. Mascotas"
                  maxLength={60}
                />
              )}
            />
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Tipo" htmlFor="category-kind" error={form.formState.errors.kind?.message}>
              <Controller
                control={form.control}
                name="kind"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={(value) => field.onChange(value as CategoryKind)}
                    disabled={Boolean(category)}
                  >
                    <SelectTrigger id="category-kind">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="expense">Gasto</SelectItem>
                      <SelectItem value="income">Ingreso</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>

            {kind === 'expense' && (
              <FormField
                label="Clasificación 50/30/20"
                htmlFor="category-bucket"
                error={form.formState.errors.bucket?.message}
              >
                <Controller
                  control={form.control}
                  name="bucket"
                  render={({ field }) => (
                    <Select
                      value={field.value ?? 'wants'}
                      onValueChange={(value) => field.onChange(value as BudgetBucket)}
                    >
                      <SelectTrigger id="category-bucket">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(BUCKET_LABELS)
                          .filter(([value]) => value !== 'savings')
                          .map(([value, label]) => (
                            <SelectItem key={value} value={value}>
                              {label}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </FormField>
            )}
          </div>

          <FormField label="Color" error={form.formState.errors.color?.message}>
            <Controller
              control={form.control}
              name="color"
              render={({ field }) => (
                <div className="flex flex-wrap gap-2">
                  {COLORS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => field.onChange(color)}
                      aria-label={`Color ${color}`}
                      aria-pressed={field.value === color}
                      className={cn(
                        'size-8 rounded-lg border-2 transition-transform',
                        field.value === color
                          ? 'scale-110 border-foreground'
                          : 'border-transparent hover:scale-105',
                      )}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
              )}
            />
          </FormField>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2 className="size-4 animate-spin" />}
              {category ? 'Guardar cambios' : 'Crear categoría'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
