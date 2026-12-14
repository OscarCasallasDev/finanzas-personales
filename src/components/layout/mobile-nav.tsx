import { useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { ArrowUpRight, CalendarRange, LayoutDashboard, Menu, Plus, type LucideIcon } from 'lucide-react'
import { MOBILE_NAV_SECTIONS } from '@/app/navigation'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

function MobileLink({
  to,
  label,
  icon: Icon,
  end = false,
}: {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
}) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cn(
          'flex flex-col items-center gap-1 rounded-lg px-1 py-2 text-[10px] font-medium transition-colors',
          isActive ? 'text-primary' : 'text-subtle hover:text-foreground',
        )
      }
    >
      <Icon className="size-5" />
      {label}
    </NavLink>
  )
}

export function MobileNav({ onQuickAdd }: { onQuickAdd: () => void }) {
  const [moreOpen, setMoreOpen] = useState(false)
  const location = useLocation()
  const isMoreActive = MOBILE_NAV_SECTIONS.some((section) =>
    section.items.some(
      (item) => location.pathname === item.to || location.pathname.startsWith(`${item.to}/`),
    ),
  )

  return (
    <>
      <nav className="fixed inset-x-0 bottom-0 z-50 border-t border-border/80 bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
        <div className="mx-auto grid max-w-md grid-cols-5 items-center px-2">
          <MobileLink to="/" label="Inicio" icon={LayoutDashboard} end />
          <MobileLink to="/quincenas" label="Quincenas" icon={CalendarRange} />
          <div className="flex justify-center">
            <button
              type="button"
              onClick={onQuickAdd}
              aria-label="Registrar movimiento"
              className="-mt-5 grid size-12 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-[0_12px_30px_-10px_rgba(52,224,161,0.9)] transition-transform active:scale-95"
            >
              <Plus className="size-6" />
            </button>
          </div>
          <MobileLink to="/gastos" label="Gastos" icon={ArrowUpRight} />
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className={cn(
              'flex flex-col items-center gap-1 rounded-lg px-1 py-2 text-[10px] font-medium transition-colors',
              isMoreActive ? 'text-primary' : 'text-subtle hover:text-foreground',
            )}
          >
            <Menu className="size-5" />
            Más
          </button>
        </div>
      </nav>

      <Dialog open={moreOpen} onOpenChange={setMoreOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Más secciones</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {MOBILE_NAV_SECTIONS.map((section) => (
              <div key={section.title}>
                <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-subtle/80">
                  {section.title}
                </p>
                <div className="grid gap-0.5">
                  {section.items.map((item) => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      onClick={() => setMoreOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors',
                          isActive
                            ? 'bg-primary/10 font-medium text-primary'
                            : 'text-muted hover:bg-elevated hover:text-foreground',
                        )
                      }
                    >
                      <item.icon className="size-4" />
                      {item.label}
                    </NavLink>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
