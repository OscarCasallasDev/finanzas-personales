import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  CalendarRange,
  CreditCard,
  LayoutDashboard,
  PiggyBank,
  Repeat,
  Settings,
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

/** Apartados principales de la Fase 4: dinero real, quincena, tarjeta y control. */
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
    title: 'Mi quincena',
    items: [
      { to: '/quincenas', label: 'Mi quincena', icon: CalendarRange },
      { to: '/gastos-fijos', label: 'Gastos fijos', icon: Repeat },
      { to: '/ahorros', label: 'Ahorro', icon: PiggyBank },
    ],
  },
  {
    title: 'Tarjeta BBVA',
    items: [{ to: '/tarjeta', label: 'Tarjeta BBVA', icon: CreditCard }],
  },
  {
    title: 'Estadísticas',
    items: [{ to: '/reportes', label: 'Estadísticas', icon: BarChart3 }],
  },
  {
    title: 'Calendario',
    items: [{ to: '/calendario', label: 'Calendario', icon: CalendarDays }],
  },
  {
    title: 'Configuración',
    items: [
      { to: '/cuentas', label: 'Cuentas', icon: Wallet },
      { to: '/configuracion', label: 'Configuración', icon: Settings },
    ],
  },
]

export const ALL_NAV_ITEMS = NAV_SECTIONS.flatMap((section) => section.items)

/** Grupos que se muestran en el botón "Más" del móvil. */
export const MOBILE_NAV_SECTIONS = NAV_SECTIONS.filter(
  (section) => section.title !== 'Inicio',
)
