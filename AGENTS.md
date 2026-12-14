# AGENTS.md — Reglas permanentes del proyecto

## 1. Proyecto

Aplicación web personal de finanzas en pesos colombianos (COP). Registra ingresos,
gastos fijos y variables, cuentas con transferencias, presupuestos mensuales y por quincena,
reservas para pagos futuros entre quincenas, metas de ahorro, deudas personales, tarjeta de
crédito, calendario, estadísticas y configuración. Usa autenticación anónima de Supabase (sin
pantalla de login) y RLS por identidad anónima. Uso previsto: una persona, desde 2027 en
adelante. La fase 3 simplificó la experiencia en seis apartados: Inicio, Movimientos,
Planificación, Deudas, Estadísticas y Configuración.

## 2. Stack

React 19 + TypeScript estricto + Vite 7 · Tailwind CSS 4 · componentes estilo shadcn/ui
sobre Radix · Lucide · React Hook Form + Zod · TanStack Query 5 · Recharts ·
date-fns · Supabase (PostgreSQL + Auth anónima) · Vitest · PWA (vite-plugin-pwa).

## 3. Comandos

| Comando | Uso |
| --- | --- |
| `npm run dev` | Servidor local en `http://localhost:5173` |
| `npm run typecheck` | `tsc -b` sin emitir |
| `npm run lint` | ESLint de todo el proyecto |
| `npm test` | Vitest (dominio financiero) |
| `npm run test:sql` | Migración + RLS + RPC sobre PostgreSQL embebido (PGlite) |
| `npm run check:supabase` | Verificación real: sesión anónima + lectura de tablas/RPC |
| `npm run build` | Typecheck + build de producción |
| `npm run preview` | Sirve `dist/` |

Antes de cerrar un cambio: `npm run typecheck && npm run lint && npm test && npm run build`.
No declarar una verificación como exitosa sin haberla ejecutado.

## 4. Arquitectura (reglas de dependencia)

Capas, de arriba hacia abajo:

1. `src/app/` y `src/modules/*/pages|components` — UI. No acceden a Supabase.
2. `src/hooks/` — React Query (caché, mutaciones, invalidación).
3. `src/services/` — acceso a datos Supabase (único lugar con `.from()` / `.rpc()`).
4. `src/domain/` — cálculos financieros puros y testeables. Sin React ni Supabase.
5. `src/lib/` — utilidades transversales (dinero, fechas, formato, `cn`).
6. `src/types/` — tipos de fila de base de datos y tipos de dominio.

Reglas:

- Un componente visual no contiene consultas, SQL ni cálculos financieros complejos.
- Toda lectura/escritura pasa por `services` y se consume vía hooks. No duplicar consultas.
- Los cálculos de saldos, totales y presupuestos viven en `src/domain/financial.ts`; las
  quincenas en `src/domain/pay-periods.ts`, la tarjeta en `src/domain/credit-card.ts` y la
  disponibilidad global/reservas en `src/domain/reserves.ts`. Deben tener prueba unitaria
  cuando cambien.
- Operaciones que tocan varias filas (transferencia, pago de deuda, aporte de ahorro,
  generación recurrente) se ejecutan mediante RPC SQL atómico, nunca con dos llamadas
  desde el cliente.
- Tipos: nada de `any`. Preferir `unknown` + validación/narrowing.
- Importaciones absolutas con alias `@/`.
- Navegación: seis apartados en `src/app/navigation.ts`; no crear módulos duplicados. Las
  acciones de creación de movimientos usan el formulario simplificado `QuickAddDialog`; los
  formularios detallados quedan para edición o flujos especializados.
- Categorías de ingreso: helpers en `src/lib/categories.ts`; no mostrar ni crear categorías de
  ingreso distintas a Salario/Otros en la UI.

## 5. Dinero, fechas y períodos

- Dinero en PostgreSQL: `numeric(14,2)`. En TypeScript: **centavos enteros** (`amountCents`)
  mediante `src/lib/money.ts`. Nunca sumar floats. Formatear solo en la capa visual.
- COP: separador de miles `.`, decimal `,`, símbolo `$`.
- Fechas de negocio: `date` (sin hora) y strings `YYYY-MM-DD`. No convertir a UTC ni
  desplazar días. "Hoy" se calcula en `America/Bogota` (`src/lib/dates.ts`).
- El período seleccionado (año/mes) es solo un filtro de UI: nunca modifica fechas ni
  registros. No codificar 2027 como único año.
- Quincenas: `pay_period` (`mid`/`end`) + `period_month` (día 1 del mes ancla). El 15 cubre
  15→fin de mes; fin de mes cubre 1→14 del mes siguiente. Toda regla está en
  `src/domain/pay-periods.ts`.
- Tarjeta: compras = deuda; pagos = gasto + reducción de capital. Proyecciones/intereses
  estimados no son movimientos. Amortización francesa y redondeo al peso en
  `src/domain/credit-card.ts`.
- Reglas financieras canónicas: `docs/FINANCIAL_RULES.md`. Leerlas antes de tocar cálculos.
- Ingresos: solo categorías visibles **Salario** y **Otros ingresos**; origen libre obligatorio
  para Otros. Un préstamo recibido se registra con `register_loan_income`: crea el ingreso
  marcado `is_loan_income` y una deuda asociada; **no** cuenta como ingreso ganado en
  estadísticas, distribución por categoría ni resumen de ingresos, pero sí en el saldo de la
  cuenta y en el efectivo recibido de la quincena.
- **Disponible global** = saldo real de cuentas − reservas vigentes (gastos pendientes +
  objetivos de reserva activos completos + próxima cuota de tarjeta sin objetivo + ahorro
  aportado). No restar otra vez gastos pagados. `domain/reserves.ts` es la fuente de verdad.
- **Reservas para pagos futuros**: `reserve_targets` y `reserve_allocations`; asignaciones
  únicas por objetivo + quincena + mes ancla, suma ≤ objetivo (trigger). Son asignaciones
  presupuestales: no son movimientos ni pagos. Si existe objetivo de tarjeta/deuda, no sumar
  además la reserva automática de ese tipo.
- Categorías de gasto: crear, editar, archivar y eliminar con `delete_category_safely`; una
  categoría usada se reasigna a otra del mismo tipo (movimientos, recurrentes y presupuestos,
  fusionando asignaciones). Nunca eliminar movimientos. Categorías del sistema protegidas.
- Funciones de fase 3 (reservas, préstamos, borrado seguro) están detrás de
  `usePhase3Ready`; la app sigue funcionando antes de aplicar la migración incremental.

## 6. Seguridad

- Solo variables `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`. Prohibido `service_role`
  en el frontend.
- Toda tabla nueva debe: `enable row level security`, políticas por `user_id = (select auth.uid())`
  y `grant` explícito a `authenticated`. Sin políticas abiertas.
- Los datos personales iniciales (`seed_phase2_data`) solo se cargan con acción manual del
  usuario; nunca automáticamente para visitantes. Es idempotente por `profiles.phase2_seeded_at`.
- El cliente usa la sesión anónima persistida por `@supabase/supabase-js`. No hay login,
  registro, logout ni selector de perfiles.
- Operaciones multi-fila: función SQL `security invoker` con validaciones, no `security definer`
  salvo triggers internos.
- No registrar datos financieros ni tokens en consola. Errores al usuario sin filtrar SQL.

## 7. Convenciones

- Archivos y carpetas: `kebab-case`. Componentes React: `PascalCase.tsx`.
- Hooks: `useAlgo` en `src/hooks/use-algo.ts`. Servicios: `algo.service.ts`.
- Tablas/columnas SQL: `snake_case` plural. Tipos TS de fila: `XxxRow`. Dominio: `Xxx`.
- Montos: sufijo `Cents` cuando es entero de centavos.
- Estados de transacción: `pending` (esperado/pendiente de pago) y `settled` (recibido/pagado).
- Fechas: sufijo `Date` para `YYYY-MM-DD`.
- Español para textos de interfaz; inglés para código.

## 8. Pruebas

- `src/domain/*.test.ts` y `src/lib/money.test.ts` con Vitest (entorno node). Cubren:
  ingresos recibidos vs esperados, gastos pagados vs pendientes, saldos, transferencias
  (no alteran patrimonio), filtros mensuales/anuales, presupuestos y alertas 80/100/excedido,
  recurrencias idempotentes, deudas y aportes de ahorro sin doble conteo, precisión monetaria.
- `npm run test:sql` ejecuta las tres migraciones reales sobre PostgreSQL embebido (PGlite)
  con stubs de `auth.uid()`/roles y valida RLS, RPC atómicas, triggers, seed idempotente,
  quincenas, tarjeta, préstamos, reservas y borrado seguro de categorías (50 comprobaciones).
  Es una aproximación local: no sustituye la verificación en Supabase.
- `npm test` incluye 69 pruebas unitarias (dominio, quincenas, tarjeta, reservas, préstamos y
  dinero).
- Las RPC y RLS también se validan contra Supabase real con el checklist de
  `docs/MANUAL_TESTS.md` (no hay credenciales en el repo; no simular resultados).
- No agregar dependencias de testing sin necesidad.

## 9. Cómo modificar una funcionalidad

1. Localizar archivos en `PROJECT_MAP.md` (no explorar todo el repo).
2. Leer solo esos archivos y `docs/FINANCIAL_RULES.md` si toca dinero.
3. Cambiar en la capa correcta; si cambia el contrato, actualizar tipos, servicios y hooks.
4. Si cambia el esquema, crear una migración nueva en `supabase/migrations/` (no editar
   migraciones ya aplicadas).
5. Agregar/ajustar pruebas de dominio y ejecutar la verificación completa.
6. Actualizar `PROJECT_MAP.md` y, si aplica, `README.md`/`AGENTS.md`.

## 10. Actualización de documentación

- Crear/eliminar/renombrar/mover un archivo o cambiar su responsabilidad ⇒ actualizar
  `PROJECT_MAP.md` en el mismo cambio.
- Cambiar reglas de negocio ⇒ actualizar `docs/FINANCIAL_RULES.md`.
- No generar documentación adicional sin necesidad.

## 11. Economía de tokens para agentes

- No leer todo el proyecto. Usar `PROJECT_MAP.md` y luego grep/lectura puntual.
- No repetir análisis ya documentados aquí o en `PROJECT_MAP.md`.
- No reinstalar dependencias ni reescribir archivos que ya funcionan.
- No ejecutar comandos exploratorios repetidos; una verificación final es suficiente.
- Implementar solo el alcance solicitado; las mejoras opcionales se anotan como pendientes.

## 12. Limitaciones conocidas (v1)

- La identidad anónima vive en el navegador: no se comparte entre dispositivos ni se
  recupera si se borra el almacenamiento local. Para multidispositivo se necesitaría
  vincular un método de login (fuera de alcance).
- Sin sincronización offline: las mutaciones requieren red y se confirman contra el servidor.
- Los saldos se calculan en cliente a partir de todos los movimientos del usuario; revisar
  la estrategia si el volumen supera ~50.000 movimientos.
