import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/components/ui/toast'
import {
  useCategoryUsage,
  useDeleteCategorySafely,
  useSetCategoryActive,
} from '@/hooks/use-categories'
import { toErrorMessage } from '@/lib/utils'
import type { Category } from '@/types/domain'

export function CategoryDeleteDialog({
  open,
  onOpenChange,
  category,
  categories,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  category: Category | null
  categories: readonly Category[]
}) {
  const toast = useToast()
  const usageQuery = useCategoryUsage(category?.id ?? null, open)
  const deleteMutation = useDeleteCategorySafely()
  const activeMutation = useSetCategoryActive()
  const [replacementId, setReplacementId] = useState('')
  const isPending = deleteMutation.isPending || activeMutation.isPending

  useEffect(() => {
    if (!open) return
    setReplacementId('')
  }, [open, category?.id])

  const usage = usageQuery.data
  const totalUsage = usage ? usage.transactions + usage.budgets + usage.recurring : 0
  const replacements = category
    ? categories.filter(
        (item) =>
          item.id !== category.id &&
          item.kind === category.kind &&
          item.isActive &&
          !item.systemKey,
      )
    : []

  const archive = () => {
    if (!category) return
    activeMutation.mutate(
      { id: category.id, isActive: false },
      {
        onSuccess: () => {
          toast.success('Categoría archivada. Ya no aparece en formularios nuevos.')
          onOpenChange(false)
        },
        onError: (error) => toast.error(toErrorMessage(error)),
      },
    )
  }

  const remove = (replacement: string | null) => {
    if (!category) return
    deleteMutation.mutate(
      { id: category.id, replacementId: replacement },
      {
        onSuccess: () => {
          toast.success('Categoría eliminada. Los movimientos históricos se conservaron.')
          onOpenChange(false)
        },
        onError: (error) => toast.error(toErrorMessage(error)),
      },
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Eliminar “{category?.name ?? ''}”</DialogTitle>
          <DialogDescription>
            Los movimientos financieros nunca se eliminan. Si la categoría está en uso, reasígnalos
            a otra o archívala.
          </DialogDescription>
        </DialogHeader>

        {usageQuery.isPending ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted">
            <Loader2 className="size-4 animate-spin" /> Revisando registros asociados…
          </div>
        ) : usageQuery.isError ? (
          <p className="rounded-xl border border-expense/30 bg-expense/[0.05] p-3 text-xs text-expense">
            {toErrorMessage(usageQuery.error)}
          </p>
        ) : totalUsage === 0 ? (
          <div className="space-y-3 text-sm">
            <p className="rounded-xl border border-border bg-surface/60 p-3 text-muted">
              Esta categoría no tiene movimientos, presupuestos ni gastos fijos asociados. Puedes
              eliminarla definitivamente.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2 rounded-xl border border-border bg-surface/60 p-3 text-center">
              <div>
                <p className="text-lg font-semibold">{usage?.transactions ?? 0}</p>
                <p className="text-[10px] uppercase tracking-wide text-subtle">Movimientos</p>
              </div>
              <div>
                <p className="text-lg font-semibold">{usage?.budgets ?? 0}</p>
                <p className="text-[10px] uppercase tracking-wide text-subtle">Presupuestos</p>
              </div>
              <div>
                <p className="text-lg font-semibold">{usage?.recurring ?? 0}</p>
                <p className="text-[10px] uppercase tracking-wide text-subtle">Gastos fijos</p>
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium uppercase tracking-wide text-muted">
                Reasignar todo a
              </p>
              <Select value={replacementId || undefined} onValueChange={setReplacementId}>
                <SelectTrigger aria-label="Categoría de reemplazo">
                  <SelectValue placeholder="Selecciona otra categoría" />
                </SelectTrigger>
                <SelectContent>
                  {replacements.length === 0 && (
                    <SelectItem value="__none" disabled>
                      No hay otra categoría activa
                    </SelectItem>
                  )}
                  {replacements.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[11px] leading-relaxed text-subtle">
                {replacements.length > 0
                  ? 'Los movimientos, gastos fijos y presupuestos pasarán a la categoría elegida.'
                  : 'Crea otra categoría de gasto o archiva esta.'}
              </p>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={isPending}>
            Cancelar
          </Button>
          {usage && totalUsage > 0 && (
            <Button type="button" variant="secondary" onClick={archive} disabled={isPending}>
              {activeMutation.isPending && <Loader2 className="size-4 animate-spin" />}
              Archivar
            </Button>
          )}
          <Button
            type="button"
            variant="destructive"
            disabled={isPending || !usage || (totalUsage > 0 && !replacementId)}
            onClick={() => remove(totalUsage > 0 ? replacementId : null)}
          >
            {deleteMutation.isPending && <Loader2 className="size-4 animate-spin" />}
            {totalUsage > 0 ? 'Reasignar y eliminar' : 'Eliminar categoría'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
