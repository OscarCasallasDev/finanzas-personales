import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  CalendarRange,
  ChartPie,
  CreditCard,
  HandCoins,
  LayoutDashboard,
  PiggyBank,
  Repeat,
  Settings,
  Target,
  Wallet,
  type LucideIcon,
} from 'lucide-react'

export type NavItem = {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
}

export type NavSection = {
  title: string
  items: NavItem[]
}

/** Seis apartados principales. Los subitems reutilizan las páginas existentes. */
export const NAV_SECTIONS: NavSection[] = [
  {
    title: 'Inicio',
    items: [{ to: '/', label: 'Resumen', icon: LayoutDashboard, end: true }],
  },
  {
    title: 'Movimientos',
    items: [
      { to: '/ingresos', label: 'Ingresos', icon: ArrowDownLeft },
      { to: '/gastos', label: 'Gastos', icon: ArrowUpRight },
      { to: '/transferencias', label: 'Transferencias', icon: ArrowLeftRight },
    ],
  },
  {
    title: 'Planificación',
    items: [
      { to: '/quincenas', label: 'Mi quincena', icon: CalendarRange },
      { to: '/gastos-fijos', label: 'Gastos fijos', icon: Repeat },
      { to: '/reservas', label: 'Reservas', icon: Target },
      { to: '/ahorros', label: 'Ahorro', icon: PiggyBank },
      { to: '/presupuestos', label: 'Presupuestos', icon: ChartPie },
      { to: '/calendario', label: 'Calendario', icon: CalendarDays },
    ],
  },
  {
    title: 'Deudas',
    items: [
      { to: '/tarjeta', label: 'Tarjeta de crédito', icon: CreditCard },
      { to: '/deudas', label: 'Deudas personales', icon: HandCoins },
    ],
  },
  {
    title: 'Estadísticas',
    items: [{ to: '/reportes', label: 'Estadísticas', icon: BarChart3 }],
  },
  {
    title: 'Configuración',
    items: [
      { to: '/cuentas', label: 'Cuentas', icon: Wallet },
      { to: '/configuracion', label: 'Categorías y preferencias', icon: Settings },
    ],
  },
]

export const ALL_NAV_ITEMS = NAV_SECTIONS.flatMap((section) => section.items)

/** Grupos que se muestran en el botón "Más" del móvil. */
export const MOBILE_NAV_SECTIONS = NAV_SECTIONS.filter(
  (section) => section.title !== 'Inicio',
)
