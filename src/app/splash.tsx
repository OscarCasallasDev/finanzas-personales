import { AlertTriangle, RefreshCw, ShieldCheck } from 'lucide-react'
import { Brand } from '@/components/layout/brand'
import { Button } from '@/components/ui/button'

export function SplashScreen() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 px-6 text-center">
      <Brand />
      <div className="flex items-center gap-2 text-sm text-muted">
        <span className="size-4 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
        Preparando tu espacio financiero…
      </div>
      <p className="max-w-xs text-xs leading-relaxed text-subtle">
        Se está creando o recuperando tu identidad anónima en este navegador.
      </p>
    </div>
  )
}

export function FatalErrorScreen({
  message,
  onRetry,
}: {
  message: string
  onRetry: () => void
}) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-5 px-5 py-12">
      <Brand />
      <div className="w-full max-w-lg rounded-2xl border border-expense/30 bg-card p-6">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-expense/10 text-expense">
            <AlertTriangle className="size-5" />
          </span>
          <div className="space-y-1">
            <h1 className="text-lg font-semibold">No se pudo iniciar la sesión anónima</h1>
            <p className="text-sm text-muted">{message}</p>
          </div>
        </div>

        <ul className="mt-5 space-y-2 rounded-xl border border-border bg-surface/60 p-4 text-xs text-muted">
          <li className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-primary" />
            Verifica en Supabase que Authentication → Providers → Anonymous esté habilitado.
          </li>
          <li className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-primary" />
            Confirma que ejecutaste la migración en supabase/migrations.
          </li>
          <li className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-primary" />
            Revisa que VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY sean correctas y vuelve a
            desplegar o reiniciar el servidor.
          </li>
        </ul>

        <Button className="mt-5 w-full" onClick={onRetry}>
          <RefreshCw className="size-4" />
          Reintentar
        </Button>
      </div>
    </div>
  )
}
