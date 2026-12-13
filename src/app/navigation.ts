import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  CalendarRange,
  ChartPie,
  CreditCard,
  HandCoins,
  LayoutDashboard,
  PiggyBank,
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

export const NAV_SECTIONS: NavSection[] = [
  {
    title: 'General',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/quincenas', label: 'Mis quincenas', icon: CalendarRange },
      { to: '/calendario', label: 'Calendario', icon: CalendarDays },
    ],
  },
  {
    title: 'Finanzas',
    items: [
      { to: '/ingresos', label: 'Ingresos', icon: ArrowDownLeft },
      { to: '/gastos', label: 'Gastos', icon: ArrowUpRight },
      { to: '/cuentas', label: 'Cuentas', icon: Wallet },
      { to: '/presupuestos', label: 'Presupuestos', icon: ChartPie },
      { to: '/ahorros', label: 'Ahorros y metas', icon: PiggyBank },
      { to: '/tarjeta', label: 'Tarjeta de crédito', icon: CreditCard },
      { to: '/deudas', label: 'Deudas personales', icon: HandCoins },
    ],
  },
  {
    title: 'Análisis',
    items: [
      { to: '/reportes', label: 'Reportes', icon: BarChart3 },
      { to: '/configuracion', label: 'Configuración', icon: Settings },
    ],
  },
]

export const ALL_NAV_ITEMS = NAV_SECTIONS.flatMap((section) => section.items)

export const MOBILE_EXTRA_ITEMS = ALL_NAV_ITEMS.filter((item) =>
  [
    '/quincenas',
    '/calendario',
    '/ingresos',
    '/cuentas',
    '/presupuestos',
    '/ahorros',
    '/tarjeta',
    '/deudas',
    '/reportes',
    '/configuracion',
  ].includes(item.to),
)
