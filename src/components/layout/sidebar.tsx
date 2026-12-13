import { Link, NavLink } from 'react-router-dom'
import { ArrowUpRight, Plus, ShieldCheck } from 'lucide-react'
import { NAV_SECTIONS } from '@/app/navigation'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { Brand } from './brand'

export function Sidebar({ onQuickAdd }: { onQuickAdd: () => void }) {
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-border/70 bg-surface/40 backdrop-blur-xl lg:flex">
      <div className="px-5 pb-5 pt-6">
        <Brand />
      </div>

      <div className="px-4 pb-5">
        <Button className="w-full justify-start" onClick={onQuickAdd}>
          <Plus className="size-4" />
          Registrar movimiento
        </Button>
      </div>

      <nav className="no-scrollbar flex-1 space-y-6 overflow-y-auto px-3 pb-6">
        {NAV_SECTIONS.map((section) => (
          <div key={section.title}>
            <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-subtle/80">
              {section.title}
            </p>
            <div className="space-y-0.5">
              {section.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn(
                      'group flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors',
                      isActive
                        ? 'bg-primary/10 font-medium text-primary'
                        : 'text-muted hover:bg-card hover:text-foreground',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <item.icon
                        className={cn(
                          'size-[18px]',
                          isActive ? 'text-primary' : 'text-subtle group-hover:text-foreground',
                        )}
                      />
                      <span className="flex-1">{item.label}</span>
                      {isActive && <span className="size-1.5 rounded-full bg-primary" />}
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-border/70 p-4">
        <div className="rounded-xl border border-border bg-card/60 p-3">
          <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted">
            <ShieldCheck className="size-3.5 text-primary" />
            Datos privados
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-subtle">
            Protegidos con RLS y una identidad anónima guardada en este navegador.
          </p>
          <Link
            to="/configuracion"
            className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
          >
            Respaldo y exportación
            <ArrowUpRight className="size-3" />
          </Link>
        </div>
      </div>
    </aside>
  )
}
