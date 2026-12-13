# PROJECT_MAP — Mapa de navegación del código

Ruta raíz del proyecto: la carpeta que contiene este archivo.
Regla: si se crea, elimina, renombra o cambia la responsabilidad de un archivo/módulo,
actualizar este mapa en el mismo cambio.

## Documentación y configuración raíz

| Ruta | Responsabilidad |
| --- | --- |
| `AGENTS.md` | Reglas permanentes para agentes: arquitectura, seguridad, comandos, tokens. |
| `PROJECT_MAP.md` | Este mapa de archivos y relaciones. |
| `README.md` | Instalación, conexión de Supabase, despliegue, respaldos y alcance. |
| `docs/FINANCIAL_RULES.md` | Reglas canónicas de cálculo y fuentes de verdad. |
| `docs/MANUAL_TESTS.md` | Checklist de verificación de RLS/RPC contra Supabase real. |
| `.env.example` | Variables de entorno requeridas (sin credenciales). |
| `vercel.json` | Reescritura SPA, build y cabeceras de caché. |
| `vite.config.ts` | React, Tailwind, PWA, alias `@/` y configuración de Vitest. |
| `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json` | TypeScript estricto y alias. |
| `eslint.config.js` | Reglas de lint (sin `any`, hooks, refresh). |
| `package.json` | Dependencias y scripts (`dev`, `build`, `lint`, `test`, `typecheck`). |
| `index.html` | HTML base, metadatos PWA y tema oscuro. |
| `scripts/validate-sql.mjs` | Test de integración SQL: migración + RLS + RPC en PostgreSQL embebido (PGlite). |

## Assets públicos

| Ruta | Responsabilidad |
| --- | --- |
| `public/favicon.svg` | Icono vectorial. |
| `public/apple-touch-icon.png` | Icono iOS (180×180). |
| `public/icons/icon-192.png`, `icon-512.png`, `icon-maskable-512.png` | Iconos del manifest PWA. |

## Base de datos

| Ruta | Responsabilidad |
| --- | --- |
| `supabase/migrations/20261201090000_init_finanzas.sql` | Esquema completo: enums, tablas, constraints, índices, triggers, semilla, RPC atómicas, RLS, grants. |

Tablas: `profiles`, `budget_settings`, `accounts`, `categories`, `recurring_expenses`,
`transactions`, `budgets`, `savings_goals`, `savings_contributions`, `debts`, `debt_payments`.

RPC: `create_transfer`, `register_debt_payment`, `delete_debt_payment`, `delete_debt`,
`register_savings_contribution`, `delete_savings_contribution`, `delete_savings_goal`,
`generate_recurring_expenses`, `recurring_due_dates`.

## Entrada de la aplicación

| Ruta | Responsabilidad |
| --- | --- |
| `src/main.tsx` | Monta React, QueryClient, ToastProvider y Router. |
| `src/index.css` | Tokens de diseño Tailwind 4, fondo fintech, utilidades. |
| `src/app/App.tsx` | Verifica credenciales, bootstrap de sesión anónima y define rutas. |
| `src/app/setup-screen.tsx` | Guía cuando faltan credenciales; no simula datos. |
| `src/app/splash.tsx` | Pantallas de carga y error fatal de sesión. |
| `src/app/not-found.tsx` | Ruta 404. |
| `src/app/navigation.ts` | Definición de secciones del menú lateral e inferior. |

## Capas transversales

| Ruta | Responsabilidad |
| --- | --- |
| `src/types/database.ts` | Tipos de filas/inserts/RPC alineados con la migración SQL. |
| `src/types/domain.ts` | Tipos de dominio en camelCase y centavos; re-exporta enums. |
| `src/lib/env.ts` | Lectura y validación de variables `VITE_SUPABASE_*`. |
| `src/lib/supabase.ts` | Cliente oficial único y sesión anónima memoizada. |
| `src/lib/query-client.ts` | Configuración global de TanStack Query. |
| `src/lib/query-keys.ts` | Claves de caché centralizadas. |
| `src/lib/money.ts` | Centavos, parseo/formato COP, inputs monetarios. |
| `src/lib/money.test.ts` | Pruebas de precisión y formato monetario. |
| `src/lib/dates.ts` | Fechas sin hora, “hoy” en America/Bogota, períodos, etiquetas. |
| `src/lib/validation.ts` | Esquemas Zod compartidos (montos, fechas, textos). |
| `src/lib/csv.ts` | Generación de CSV con escape y BOM. |
| `src/lib/chart.ts` | Paleta y estilos de Recharts. |
| `src/lib/labels.ts` | Etiquetas en español de enums. |
| `src/lib/utils.ts` | `cn`, `AppError`, traducción de errores, descarga de archivos. |
| `src/domain/financial.ts` | Cálculos puros: saldos, resúmenes, presupuestos, ahorros, deudas, recurrencias. |
| `src/domain/financial.test.ts` | 28 pruebas de las reglas financieras. |

### Servicios (único acceso a Supabase)

| Ruta | Responsabilidad |
| --- | --- |
| `src/services/base.ts` | Manejo uniforme de errores PostgREST y `requireData`. |
| `src/services/mappers.ts` | Fila SQL (snake_case/numeric) → dominio (camelCase/centavos). |
| `src/services/accounts.service.ts` | CRUD de cuentas y archivado. |
| `src/services/categories.service.ts` | CRUD lógico de categorías. |
| `src/services/transactions.service.ts` | Ingresos/gastos, eliminación y RPC de transferencia. |
| `src/services/budgets.service.ts` | Presupuestos por año, upsert y preferencias 50/30/20. |
| `src/services/recurring.service.ts` | Plantillas recurrentes y generación idempotente. |
| `src/services/savings.service.ts` | Metas, aportes y RPC de eliminación en cascada. |
| `src/services/debts.service.ts` | Deudas, pagos y eliminación atómica. |
| `src/services/export.service.ts` | Respaldo JSON completo de la información. |

### Hooks de datos

| Ruta | Responsabilidad |
| --- | --- |
| `src/hooks/use-session.ts` | Bootstrap de la sesión anónima. |
| `src/hooks/use-period.tsx` | Contexto de año/mes persistido en localStorage. |
| `src/hooks/use-accounts.ts` | Consultas/mutaciones de cuentas. |
| `src/hooks/use-categories.ts` | Consultas/mutaciones de categorías. |
| `src/hooks/use-transactions.ts` | Movimientos y transferencias con invalidación. |
| `src/hooks/use-budgets.ts` | Presupuestos y preferencias. |
| `src/hooks/use-recurring.ts` | Plantillas y generación mensual. |
| `src/hooks/use-savings.ts` | Metas y aportes. |
| `src/hooks/use-debts.ts` | Deudas y pagos. |

## Componentes UI reutilizables

| Ruta | Responsabilidad |
| --- | --- |
| `src/components/ui/button.tsx` | Botón con variantes (primario, secundario, destructivo…). |
| `src/components/ui/card.tsx` | Tarjeta y subcomponentes. |
| `src/components/ui/input.tsx` | Input, Textarea, Label y error de campo. |
| `src/components/ui/select.tsx` | Select accesible sobre Radix. |
| `src/components/ui/dialog.tsx` | Modal sobre Radix. |
| `src/components/ui/alert-dialog.tsx` | Diálogo de confirmación. |
| `src/components/ui/tabs.tsx` | Pestañas. |
| `src/components/ui/table.tsx` | Tabla responsive. |
| `src/components/ui/badge.tsx` | Etiquetas de estado. |
| `src/components/ui/progress.tsx` | Skeleton, barra de progreso y separador. |
| `src/components/ui/toast.tsx` | Notificaciones accesibles (`aria-live`). |

### Componentes compartidos

| Ruta | Responsabilidad |
| --- | --- |
| `src/components/shared/page-header.tsx` | Encabezado de página con acciones. |
| `src/components/shared/period-selector.tsx` | Selector mes/año con navegación. |
| `src/components/shared/search-input.tsx` | Búsqueda con limpiar. |
| `src/components/shared/form-fields.tsx` | Campo de formulario, moneda y fecha. |
| `src/components/shared/confirm-dialog.tsx` | Confirmación destructiva/no destructiva. |
| `src/components/shared/entity-selects.tsx` | Selectores de cuenta/categoría y punto de color. |
| `src/components/shared/stat-card.tsx` | Tarjeta de indicador con tendencia. |
| `src/components/shared/states.tsx` | Vacío, error, carga (tarjetas/bloques). |
| `src/components/shared/transaction-list-item.tsx` | Fila de movimiento reutilizable. |

### Layout

| Ruta | Responsabilidad |
| --- | --- |
| `src/components/layout/app-shell.tsx` | Marco, Outlet, contexto de registro rápido, QuickAdd. |
| `src/components/layout/sidebar.tsx` | Navegación lateral de escritorio. |
| `src/components/layout/mobile-nav.tsx` | Navegación inferior + sección “Más”. |
| `src/components/layout/brand.tsx` | Marca y logotipo. |

## Módulos funcionales

| Ruta | Responsabilidad |
| --- | --- |
| `src/modules/dashboard/pages/dashboard-page.tsx` | Dashboard: indicadores, pendientes, movimientos y saldos. |
| `src/modules/dashboard/components/dashboard-charts.tsx` | Gráficos de ingresos/gastos, categorías, balance y ahorro. |
| `src/modules/transactions/schemas.ts` | Validaciones de movimientos y transferencias. |
| `src/modules/transactions/components/transaction-fields.tsx` | Campos compartidos de ingreso/gasto. |
| `src/modules/transactions/components/transaction-form-dialog.tsx` | Alta/edición de ingreso o gasto. |
| `src/modules/transactions/components/quick-add-dialog.tsx` | Registro rápido: gasto, ingreso o transferencia. |
| `src/modules/incomes/pages/incomes-page.tsx` | Módulo de ingresos con filtros y estados. |
| `src/modules/expenses/schemas.ts` | Validación de gastos recurrentes. |
| `src/modules/expenses/pages/expenses-page.tsx` | Gastos variables + pestaña de fijos. |
| `src/modules/expenses/components/fixed-expenses-tab.tsx` | Obligaciones del mes, plantillas y generación. |
| `src/modules/expenses/components/recurring-expense-dialog.tsx` | Alta/edición de plantilla recurrente. |
| `src/modules/accounts/schemas.ts` | Validación de cuentas. |
| `src/modules/accounts/pages/accounts-page.tsx` | Saldos, archivado, transferencias y detalle. |
| `src/modules/accounts/components/account-dialog.tsx` | Alta/edición de cuenta. |
| `src/modules/accounts/components/transfer-dialog.tsx` | Transferencia atómica entre cuentas. |
| `src/modules/accounts/components/account-movements-dialog.tsx` | Movimientos y saldo de una cuenta. |
| `src/modules/budgets/schemas.ts` | Validación de presupuesto y distribución. |
| `src/modules/budgets/pages/budgets-page.tsx` | Presupuestos, alertas y referencia 50/30/20. |
| `src/modules/budgets/components/budget-dialog.tsx` | Alta/edición de presupuesto. |
| `src/modules/budgets/components/distribution-settings-dialog.tsx` | Edición de porcentajes (también usada por Configuración). |
| `src/modules/savings/schemas.ts` | Validación de metas y aportes. |
| `src/modules/savings/pages/savings-page.tsx` | Metas, progreso, reservado vs. transferido. |
| `src/modules/savings/components/savings-goal-dialog.tsx` | Alta/edición de meta. |
| `src/modules/savings/components/contribution-dialog.tsx` | Aporte reservado o transferido. |
| `src/modules/savings/components/goal-history-dialog.tsx` | Historial de aportes. |
| `src/modules/debts/schemas.ts` | Validación de deudas y pagos. |
| `src/modules/debts/pages/debts-page.tsx` | Deudas, vencimientos y pagos. |
| `src/modules/debts/components/debt-dialog.tsx` | Alta/edición de deuda. |
| `src/modules/debts/components/debt-payment-dialog.tsx` | Registro de pago validado contra el saldo. |
| `src/modules/debts/components/debt-history-dialog.tsx` | Historial de pagos. |
| `src/modules/reports/pages/reports-page.tsx` | Reportes, comparaciones y exportación CSV/JSON. |
| `src/modules/settings/schemas.ts` | Validación de categorías. |
| `src/modules/settings/pages/settings-page.tsx` | Categorías, porcentajes, respaldos e identidad. |
| `src/modules/settings/components/category-dialog.tsx` | Alta/edición de categorías. |

## Relaciones entre módulos

```text
páginas (modules/*/pages)
   ├─ hooks/*  ──────────────► services/* ──► lib/supabase.ts ──► Supabase (RLS)
   │     │                         │
   │     └─ domain/financial.ts ◄──┴─ services/mappers.ts (numeric → cents)
   ├─ components/ui + components/shared
   └─ modules/transactions (formularios reutilizados)
```

- `reports-page` reutiliza los gráficos de `dashboard` y `domain/financial`.
- `settings-page` reutiliza el diálogo de distribución de `budgets`.
- `expenses` reutiliza `TransactionFormDialog`; `app-shell` usa `QuickAddDialog`.
- `domain/financial.ts` no importa React, Supabase ni servicios; solo tipos y `lib/`.
- Los saldos, resúmenes y progresos se derivan de datos ya cargados; no existen columnas de
  saldo calculado en la base de datos (única fuente de verdad en movimientos).
