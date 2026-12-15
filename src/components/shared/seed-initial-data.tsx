import { useState } from 'react'
import { CheckCircle2, DatabaseZap, Sparkles } from 'lucide-react'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useToast } from '@/components/ui/toast'
import { useProfile } from '@/hooks/use-profile'
import { useSeedPhase2Data } from '@/hooks/use-seed'
import { formatDate } from '@/lib/dates'
import { toErrorMessage } from '@/lib/utils'

export function SeedInitialDataCard({
  compact = false,
  hideWhenSeeded = false,
}: {
  compact?: boolean
  hideWhenSeeded?: boolean
}) {
  const toast = useToast()
  const profileQuery = useProfile()
  const seedMutation = useSeedPhase2Data()
  const [confirmOpen, setConfirmOpen] = useState(false)

  const profile = profileQuery.data
  if (!profile) return null
  const seeded = Boolean(profile.phase2SeededAt || profile.phase4SeededAt)

  const handleSeed = () => {
    seedMutation.mutate(undefined, {
      onSuccess: (created) => {
        toast.success(
          created > 0
            ? 'Datos iniciales cargados. Revisa Mis quincenas y la tarjeta.'
            : 'Los datos iniciales ya estaban cargados en esta identidad.',
        )
        setConfirmOpen(false)
      },
      onError: (error) => toast.error(toErrorMessage(error)),
    })
  }

  if (seeded) {
    if (hideWhenSeeded) return null
    return (
      <Card className={compact ? 'border-primary/20 bg-primary/[0.03] p-4' : ''}>
        <CardContent className={compact ? 'flex items-start gap-3 p-0' : 'flex items-start gap-3'}>
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-income/10 text-income">
            <CheckCircle2 className="size-4" />
          </span>
          <div>
            <p className="text-sm font-medium">Datos iniciales cargados</p>
            <p className="text-xs text-muted">
              Ingresos planificados, suscripciones, deudas personales y tarjeta BBVA disponibles.
              {profile.phase2SeededAt
                ? ` Cargados el ${formatDate(profile.phase2SeededAt.slice(0, 10))}.`
                : ''}
            </p>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <>
      <Card className={compact ? 'border-primary/25 bg-primary/[0.04]' : ''}>
        <CardHeader className={compact ? 'flex-row items-start gap-3 p-4 pb-2' : undefined}>
          <div className="flex items-start gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <Sparkles className="size-4" />
            </span>
            <div>
              <CardTitle className={compact ? 'text-sm' : undefined}>Cargar mis datos iniciales</CardTitle>
              <CardDescription>
                Ingresa los valores proporcionados: dos pagos de $500.000, cinco suscripciones,
                tres deudas personales y la tarjeta BBVA con sus tres compras. No marca nada como
                pagado.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className={compact ? 'flex flex-col gap-2 p-4 pt-1 sm:flex-row sm:items-center sm:justify-between' : 'flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between'}>
          <div className="flex flex-wrap gap-1.5">
            <Badge variant="outline">Quincenas</Badge>
            <Badge variant="outline">Suscripciones</Badge>
            <Badge variant="outline">Deudas</Badge>
            <Badge variant="outline">Tarjeta</Badge>
          </div>
          <Button size={compact ? 'sm' : 'default'} onClick={() => setConfirmOpen(true)}>
            <DatabaseZap className="size-4" />
            Cargar datos
          </Button>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Cargar datos iniciales"
        description="Se crearán los ingresos planificados, suscripciones, deudas personales, la tarjeta BBVA y sus compras para esta identidad. Las obligaciones quedarán pendientes, no pagadas. La operación no se puede deshacer desde aquí, pero puedes editar o archivar los registros después."
        confirmLabel="Cargar datos"
        destructive={false}
        isPending={seedMutation.isPending}
        onConfirm={handleSeed}
      />
    </>
  )
}
