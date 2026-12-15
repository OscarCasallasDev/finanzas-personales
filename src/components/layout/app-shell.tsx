import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Outlet, Link, useLocation, useOutletContext } from 'react-router-dom'
import { Plus, Settings } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useProfile } from '@/hooks/use-profile'
import { useBootstrapPhase4Data } from '@/hooks/use-seed'
import {
  QuickAddDialog,
  type QuickTab,
} from '@/modules/transactions/components/quick-add-dialog'
import { MobileNav } from './mobile-nav'
import { Brand } from './brand'
import { Sidebar } from './sidebar'

type AppShellContext = {
  openQuickAdd: (tab?: QuickTab) => void
}

export function useQuickAdd(): AppShellContext {
  return useOutletContext<AppShellContext>()
}

export function AppShell() {
  const [quickAddOpen, setQuickAddOpen] = useState(false)
  const [quickAddTab, setQuickAddTab] = useState<QuickTab>('expense')
  const location = useLocation()
  const profileQuery = useProfile()
  const { mutate: bootstrapPhase4 } = useBootstrapPhase4Data()
  const bootstrapAttempted = useRef(false)

  useEffect(() => {
    if (!profileQuery.data || profileQuery.data.phase4SeededAt) return
    if (bootstrapAttempted.current) return
    bootstrapAttempted.current = true
    bootstrapPhase4(undefined, { onError: () => undefined })
  }, [profileQuery.data, bootstrapPhase4])

  const openQuickAdd = useCallback((tab: QuickTab = 'expense') => {
    setQuickAddTab(tab)
    setQuickAddOpen(true)
  }, [])

  const context = useMemo<AppShellContext>(() => ({ openQuickAdd }), [openQuickAdd])

  return (
    <div className="min-h-dvh">
      <Sidebar onQuickAdd={() => openQuickAdd('expense')} />

      <div className="lg:pl-64">
        <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur-xl lg:hidden">
          <div className="flex h-14 items-center justify-between px-4">
            <Brand />
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="iconSm"
                onClick={() => openQuickAdd('expense')}
                aria-label="Registrar movimiento"
              >
                <Plus className="size-4" />
              </Button>
              <Button variant="ghost" size="iconSm" asChild>
                <Link to="/configuracion" aria-label="Configuración">
                  <Settings className="size-4" />
                </Link>
              </Button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1400px] px-4 pb-28 pt-5 sm:px-6 lg:px-10 lg:pb-14 lg:pt-10">
          <div key={location.pathname} className="animate-fade-up">
            <Outlet context={context} />
          </div>
        </main>
      </div>

      <MobileNav onQuickAdd={() => openQuickAdd('expense')} />
      <QuickAddDialog
        open={quickAddOpen}
        onOpenChange={setQuickAddOpen}
        initialTab={quickAddTab}
      />
    </div>
  )
}
