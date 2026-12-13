import { Link } from 'react-router-dom'
import { ArrowLeft, Compass } from 'lucide-react'
import { Brand } from '@/components/layout/brand'
import { Button } from '@/components/ui/button'

export function NotFoundPage() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-5 py-20 text-center">
      <Brand />
      <span className="grid size-14 place-items-center rounded-2xl bg-elevated text-muted">
        <Compass className="size-7" />
      </span>
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">Esta página no existe</h1>
        <p className="text-sm text-muted">
          La dirección que abriste no corresponde a ninguna sección de la aplicación.
        </p>
      </div>
      <Button asChild>
        <Link to="/">
          <ArrowLeft className="size-4" />
          Volver al dashboard
        </Link>
      </Button>
    </div>
  )
}
