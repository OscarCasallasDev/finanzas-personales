import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  ChartPie,
  CreditCard,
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
    items: [{ to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true }],
  },
  {
    title: 'Finanzas',
    items: [
      { to: '/ingresos', label: 'Ingresos', icon: ArrowDownLeft },
      { to: '/gastos', label: 'Gastos', icon: ArrowUpRight },
      { to: '/cuentas', label: 'Cuentas', icon: Wallet },
      { to: '/presupuestos', label: 'Presupuestos', icon: ChartPie },
      { to: '/ahorros', label: 'Ahorros y metas', icon: PiggyBank },
      { to: '/deudas', label: 'Deudas', icon: CreditCard },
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
  ['/ingresos', '/cuentas', '/ahorros', '/deudas', '/reportes', '/configuracion'].includes(
    item.to,
  ),
)
