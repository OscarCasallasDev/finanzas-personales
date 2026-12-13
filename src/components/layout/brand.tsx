import { Wallet } from 'lucide-react'
import { cn } from '@/lib/utils'

export function Brand({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-primary via-emerald-400 to-teal-500 text-primary-foreground shadow-[0_8px_24px_-8px_rgba(52,224,161,0.8)]">
        <Wallet className="size-5" strokeWidth={2.3} />
      </span>
      {!compact && (
        <div className="leading-tight">
          <p className="text-sm font-semibold tracking-tight">Finanzas</p>
          <p className="text-[11px] text-subtle">Personales · COP</p>
        </div>
      )}
    </div>
  )
}
