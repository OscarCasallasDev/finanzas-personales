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
| `.env.example` | Variables de entorno requeridas (sin credenciales). `.env.local` es local e ignorado por git. |
| `vercel.json` | Reescritura SPA, build y cabeceras de caché. |
| `vite.config.ts` | React, Tailwind, PWA, alias `@/` y configuración de Vitest. |
| `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json` | TypeScript estricto y alias. |
| `eslint.config.js` | Reglas de lint (sin `any`, hooks, refresh). |
| `package.json` | Dependencias y scripts (`dev`, `build`, `lint`, `test`, `typecheck`). |
| `index.html` | HTML base, metadatos PWA y tema oscuro. |
| `scripts/validate-sql.mjs` | Test de integración SQL: migraciones + RLS + RPC en PostgreSQL embebido (PGlite), 50 comprobaciones. |
| `scripts/check-supabase.mjs` | Verificación real de `.env.local`: auth anónima + lecturas de tablas, columnas y RPC de fases 1–3, sin secretos en salida. |
## Assets públicos

| Ruta | Responsabilidad |
| --- | --- |
| `public/favicon.svg` | Icono vectorial. |
| `public/apple-touch-icon.png` | Icono iOS (180×180). |
| `public/icons/icon-192.png`, `icon-512.png`, `icon-maskable-512.png` | Iconos del manifest PWA. |

## Base de datos

| Ruta | Responsabilidad |
| --- | --- |
| `supabase/migrations/20261201090000_init_finanzas.sql` | Esquema base: enums, tablas, constraints, índices, triggers, semilla, RPC atómicas, RLS, grants. |
| `supabase/migrations/20261212180000_phase2_quincenas_tarjeta.sql` | Fase 2: quincenas, planes, asignaciones de presupuesto, tarjeta, tasas, compras, cuotas reales, pagos de tarjeta, historial de precios, seed inicial, RLS y RPC nuevas. |
| `supabase/migrations/20261214120000_phase3_experiencia_reservas.sql` | Fase 3: categorías de ingreso fijas, flag `is_loan_income`, RPC de préstamo, tablas/triggers/RLS de reservas entre quincenas y RPC de borrado seguro de categorías. Incremental; no destructiva con movimientos. |

Tablas: `profiles`, `budget_settings`, `accounts`, `categories`, `recurring_expenses`,
`transactions`, `budgets`, `savings_goals`, `savings_contributions`, `debts`, `debt_payments`,
`income_schedules`, `pay_period_plans`, `budget_allocations`, `credit_cards`,
`card_interest_rates`, `card_purchases`, `card_installment_actuals`, `card_payments`,
`recurring_expense_price_history`, `reserve_targets`, `reserve_allocations`.

RPC: `create_transfer`, `register_debt_payment`, `delete_debt_payment`, `delete_debt`,
`register_savings_contribution`, `delete_savings_contribution`, `delete_savings_goal`,
`generate_recurring_expenses`, `recurring_due_dates`, `register_card_payment`,
`delete_card_payment`, `seed_phase2_data`, `register_loan_income`, `delete_category_safely`.

## Entrada de la aplicación

| Ruta | Responsabilidad |
| --- | --- |
| `src/main.tsx` | Monta React, QueryClient, ToastProvider y Router. |
| `src/index.css` | Tokens de diseño Tailwind 4, fondo fintech, utilidades. |
| `src/app/App.tsx` | Verifica credenciales, bootstrap de sesión anónima y define rutas. |
| `src/app/setup-screen.tsx` | Guía cuando faltan credenciales; no simula datos. |
| `src/app/splash.tsx` | Pantallas de carga y error fatal de sesión. |
| `src/app/not-found.tsx` | Ruta 404. |
| `src/app/navigation.ts` | Seis apartados principales (Inicio, Movimientos, Planificación, Deudas, Estadísticas, Configuración), subitems y grupos del botón “Más” móvil. |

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
| `src/lib/categories.ts` | Helpers de categorías de ingreso fijas (Salario, Otros ingresos, préstamo interno) y categorías gestionables. |
| `src/lib/csv.ts` | Generación de CSV con escape y BOM. |
| `src/lib/chart.ts` | Paleta y estilos de Recharts. |
| `src/lib/labels.ts` | Etiquetas en español de enums. |
| `src/lib/utils.ts` | `cn`, `AppError`, traducción de errores, descarga de archivos. |
| `src/domain/financial.ts` | Cálculos puros: saldos, resúmenes, presupuestos, ahorros, deudas, recurrencias. |
| `src/domain/financial.test.ts` | 28 pruebas de las reglas financieras base. |
| `src/domain/pay-periods.ts` | Ventanas quincenales, asignación de fecha/quincena, disponibilidad, presupuestos por período y reservas de deuda. |
| `src/domain/pay-periods.test.ts` | 14 pruebas de meses 28/29/30/31, quincenas, disponibilidad y presupuestos. |
| `src/domain/credit-card.ts` | Amortización francesa, fechas de corte/pago, proyecciones, cuotas reales, resumen y simulador A–D. |
| `src/domain/credit-card.test.ts` | 13 pruebas de cuotas, intereses, fechas, pagos y escenarios. |
| `src/domain/financial-calendar.ts` | Construcción de eventos del calendario a partir de datos reales/proyecciones separadas. |
| `src/domain/reserves.ts` | Disponibilidad global (saldo real − reservas), progreso de objetivos y asignaciones por quincena. |
| `src/domain/reserves.test.ts` | 5 pruebas de reservas, progreso, filtro por quincena y disponible global. |
| `src/domain/loans.test.ts` | 3 pruebas de préstamos: no ingreso ganado, sí saldo de cuenta, exclusión de categorías. |

### Servicios (único acceso a Supabase)

| Ruta | Responsabilidad |
| --- | --- |
| `src/services/base.ts` | Manejo uniforme de errores PostgREST y `requireData`. |
| `src/services/mappers.ts` | Fila SQL (snake_case/numeric) → dominio (camelCase/centavos). |
| `src/services/accounts.service.ts` | CRUD de cuentas y archivado. |
| `src/services/categories.service.ts` | CRUD lógico, uso/dependencias y RPC de eliminación segura con reasignación. |
| `src/services/transactions.service.ts` | Ingresos/gastos, periodos, pago/reversión de obligaciones, mudanza de quincena, RPC de transferencia y de préstamo recibido. |
| `src/services/reserves.service.ts` | Objetivos de reserva, asignaciones por quincena (upsert) y sincronización de reserva de tarjeta. |
| `src/services/income-schedules.service.ts` | CRUD de ingresos planificados (día 15/último día). |
| `src/services/pay-period-plans.service.ts` | Planes por quincena (ingreso esperado y ahorro planificado). |
| `src/services/budget-allocations.service.ts` | Reparto del presupuesto mensual entre quincenas. |
| `src/services/credit-cards.service.ts` | Tarjetas, tasas, compras, cuotas reales, pagos y RPC de pago de tarjeta. |
| `src/services/seed.service.ts` | Carga manual e idempotente de los datos iniciales. |
| `src/services/profile.service.ts` | Perfil y marcador de carga inicial. |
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
| `src/hooks/use-categories.ts` | Consultas/mutaciones de categorías, uso y eliminación segura. |
| `src/hooks/use-transactions.ts` | Movimientos, transferencias, pago de obligación, cambio de quincena y registro de préstamo. |
| `src/hooks/use-reserves.ts` | Disponibilidad de fase 3 (`usePhase3Ready`), objetivos, asignaciones y reserva de tarjeta. |
| `src/hooks/use-income-schedules.ts` | Ingresos planificados. |
| `src/hooks/use-pay-period-plans.ts` | Planes de quincena. |
| `src/hooks/use-budget-allocations.ts` | Asignaciones de presupuesto por quincena. |
| `src/hooks/use-credit-cards.ts` | Tarjeta, tasas, compras, cuotas reales y pagos. |
| `src/hooks/use-profile.ts` | Perfil, marcador de seed y utilidades de invalidación. |
| `src/hooks/use-seed.ts` | Carga de datos iniciales. |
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
| `src/components/shared/seed-initial-data.tsx` | Carga manual de los datos iniciales con confirmación. |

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
| `src/modules/dashboard/pages/dashboard-page.tsx` | Inicio simplificado: dinero disponible (saldo real − reservas), resumen del mes, próximos pagos, mi quincena y 3 acciones rápidas. |
| `src/modules/dashboard/components/dashboard-charts.tsx` | Gráficos reutilizados por Estadísticas (ya no se muestran en Inicio). |
| `src/modules/quincenas/pages/quincenas-page.tsx` | Mi quincena: obligaciones, reservas entre quincenas, plan, ingresos, presupuestos y distribución. |
| `src/modules/quincenas/schemas.ts` | Validaciones de ingresos planificados, plan y asignación. |
| `src/modules/quincenas/components/income-schedule-dialog.tsx` | Alta/edición de ingreso planificado. |
| `src/modules/quincenas/components/period-plan-dialog.tsx` | Ingreso esperado y ahorro planificado por quincena. |
| `src/modules/quincenas/components/budget-allocation-dialog.tsx` | Reparto mensual por quincena. |
| `src/modules/credit-card/pages/credit-card-page.tsx` | Tarjeta con vista simple por pestañas (Resumen, Compras, Cuotas, Simulador, Tasas y pagos) y reserva del próximo pago. |
| `src/modules/credit-card/schemas.ts` | Validaciones de tarjeta, tasa, configuración conjunta tarjeta+tasa, compra, pago y cuota real. |
| `src/modules/credit-card/components/card-settings-dialogs.tsx` | “Configurar tarjeta” (banco, nombre, corte, pago, tasa mensual/EA, vigencia y confirmación) e historial de tasas. |
| `src/modules/credit-card/components/card-purchase-dialogs.tsx` | Compra, pago, cuotas reales y listado por compra. |
| `src/modules/calendar/pages/financial-calendar-page.tsx` | Calendario mensual con filtros por tipo y quincena. |
| `src/modules/expenses/components/obligation-payment-dialog.tsx` | Pago real de obligación con fecha, valor y cuenta. |
| `src/modules/transactions/schemas.ts` | Validaciones de movimientos y transferencias. |
| `src/modules/transactions/components/transaction-fields.tsx` | Campos compartidos de ingreso/gasto. |
| `src/modules/transactions/components/transaction-form-dialog.tsx` | Edición detallada de ingreso o gasto (categorías de ingreso filtradas a Salario/Otros). |
| `src/modules/transactions/components/quick-add-dialog.tsx` | Formulario simplificado “Registrar movimiento”: Gasto / Ingreso (Salario, Otros + origen + préstamo) / Transferencia, fecha de hoy por defecto. |
| `src/modules/incomes/pages/incomes-page.tsx` | Ingresos: alta desde formulario simplificado, filtros, estados, préstamos marcados y excluidos de “Recibido”. |
| `src/modules/expenses/schemas.ts` | Validación de gastos recurrentes. |
| `src/modules/expenses/pages/expenses-page.tsx` | Gastos variables del día a día; alta con formulario simplificado y edición detallada. |
| `src/modules/expenses/pages/fixed-expenses-page.tsx` | Página “Gastos fijos” bajo Planificación; reutiliza `FixedExpensesTab`. |
| `src/modules/expenses/components/fixed-expenses-tab.tsx` | Obligaciones del mes, plantillas y generación. |
| `src/modules/expenses/components/recurring-expense-dialog.tsx` | Alta/edición de plantilla recurrente. |
| `src/modules/accounts/schemas.ts` | Validación de cuentas. |
| `src/modules/accounts/pages/accounts-page.tsx` | Saldos, archivado y detalle de cuentas. |
| `src/modules/accounts/pages/transfers-page.tsx` | Página “Transferencias” bajo Movimientos: listado del período, alta y eliminación. |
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
| `src/modules/reports/pages/reports-page.tsx` | Estadísticas: gráficos por categoría, ingresos vs. gastos, evolución, comparación y exportación. |
| `src/modules/reservas/pages/reservations-page.tsx` | Reservas para pagos futuros: totales, progreso, asignaciones por quincena, alta/edición/eliminación. |
| `src/modules/reservas/schemas.ts` | Validaciones de objetivo y asignación de reserva. |
| `src/modules/reservas/components/reserve-target-dialog.tsx` | Alta/edición de objetivo de reserva (tarjeta, deuda u otro pago). |
| `src/modules/reservas/components/reserve-allocation-dialog.tsx` | Asignar/editar/retirar monto de una quincena para un objetivo. |
| `src/modules/settings/schemas.ts` | Validación de categorías. |
| `src/modules/settings/pages/settings-page.tsx` | Configuración: categorías de gasto gestionables, ingresos fijos, accesos a cuentas/gastos fijos/reservas, preferencias COP, respaldos e identidad. |
| `src/modules/settings/components/category-dialog.tsx` | Alta/edición de categorías de gasto (nombre, clasificación y color). |
| `src/modules/settings/components/category-delete-dialog.tsx` | Eliminación segura: uso, reasignación, archivo o cancelar. |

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
- `quincenas-page` combina `domain/pay-periods`, `domain/credit-card`, presupuestos y deudas.
- `calendar-page` usa `domain/financial-calendar` y `domain/credit-card`.
- `settings-page` y `dashboard` usan `SeedInitialDataCard` (carga manual).
- `settings-page` reutiliza el diálogo de distribución de `budgets`.
- `expenses` reutiliza `TransactionFormDialog` y `ObligationPaymentDialog`; `fixed-expenses-page` reutiliza `FixedExpensesTab`; `app-shell` usa `QuickAddDialog`.
- `reservas` reutiliza `useReserves`, `domain/reserves` y los diálogos de reserva en Mi quincena y Tarjeta.
- La disponibilidad global se calcula en `dashboard-page` con `domain/reserves`; las reservas explícitas de tarjeta/deuda reemplazan la reserva automática del mismo tipo.
- `domain/financial.ts` no importa React, Supabase ni servicios; solo tipos y `lib/`.
- Los saldos, resúmenes y progresos se derivan de datos ya cargados; no existen columnas de
  saldo calculado en la base de datos (única fuente de verdad en movimientos).
