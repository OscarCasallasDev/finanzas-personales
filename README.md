# Finanzas Personales

Aplicación web personal para controlar ingresos, gastos, cuentas, presupuestos, ahorros y
deudas en pesos colombianos (COP). Funciona con autenticación anónima de Supabase: no hay
pantalla de login y los datos se protegen con RLS por identidad.

## Estado de esta entrega

- Aplicación completa en código para los módulos solicitados.
- Persistencia real mediante Supabase (sin datos de ejemplo ni simulaciones).
- La interfaz muestra una guía de configuración mientras no existan credenciales.
- Las pruebas de dominio y el build de producción se ejecutan localmente.
- Las políticas RLS y las funciones atómicas requieren verificación manual contra tu
  proyecto de Supabase (checklist en `docs/MANUAL_TESTS.md`).

## Stack

React 19 · TypeScript estricto · Vite 7 · Tailwind CSS 4 · componentes estilo shadcn/ui
sobre Radix · Lucide · React Hook Form + Zod · TanStack Query 5 · Recharts · date-fns ·
Supabase (PostgreSQL + Auth anónima) · Vitest · PWA (vite-plugin-pwa).

## Requisitos

- Node.js 20 o superior (probado con Node 24) y npm.
- Un proyecto gratuito de Supabase.

## Instalación y conexión de Supabase (paso a paso)

1. **Crea el proyecto.** Entra a <https://supabase.com>, crea una organización/proyecto
   nuevo y guarda la contraseña de la base de datos. Región recomendada: São Paulo.
2. **Habilita la autenticación anónima.** En el panel del proyecto:
   `Authentication → Providers → Anonymous` → activa *Enable anonymous sign-ins* →
   guarda. No actives CAPTCHA para esta app personal.
3. **Ejecuta la migración.** Abre `SQL Editor → New query`, pega **todo** el contenido de
   `supabase/migrations/20261201090000_init_finanzas.sql` y pulsa **Run**. Esto crea:
   tablas, índices, restricciones, RLS, funciones atómicas, categorías iniciales y la cuenta
   “Efectivo”.
   Alternativa con CLI:
   ```bash
   npx supabase login
   npx supabase link --project-ref TU_PROJECT_REF
   npx supabase db push
   ```
4. **Copia las credenciales públicas.** En `Project Settings → API` copia:
   - *Project URL* → `VITE_SUPABASE_URL`
   - *anon public key* → `VITE_SUPABASE_ANON_KEY`

   Nunca uses la clave `service_role` en el frontend.
5. **Configura el archivo local.** Copia `.env.example` a `.env.local` y pega los valores:
   ```env
   VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
   VITE_SUPABASE_ANON_KEY=tu_clave_anon_publica
   ```
6. **Ejecuta la app.**
   ```bash
   npm install
   npm run dev
   ```
   Abre <http://localhost:5173>. Se crea la identidad anónima y verás el dashboard.

> Si la app muestra “Configuración pendiente”, faltan las variables de entorno o el archivo
> no se recargó: reinicia `npm run dev` después de crear `.env.local`.

## Scripts

| Comando | Descripción |
| --- | --- |
| `npm run dev` | Servidor de desarrollo |
| `npm run typecheck` | TypeScript estricto sin emitir |
| `npm run lint` | ESLint |
| `npm test` | Pruebas unitarias (Vitest) |
| `npm run build` | Typecheck + build de producción |
| `npm run preview` | Sirve `dist/` localmente |

## Funcionalidades

- **Dashboard** con indicadores del período (ingresos, gastos, balance, ahorro, pendientes,
  % de ahorro), gráficos (ingresos vs. gastos, categorías, evolución mensual y del ahorro),
  movimientos recientes, saldo por cuenta y filtros de mes/año.
- **Ingresos** con estados esperado/recibido, filtros por mes, año, categoría, estado y
  búsqueda; edición, eliminación con confirmación y marcado rápido como recibido.
- **Gastos** variables con registro rápido y filtros; gastos fijos con plantillas
  recurrentes (semanal, quincenal, mensual, anual), generación mensual idempotente,
  vencimientos y marcado pagado/pendiente.
- **Cuentas** con saldo inicial, saldo actual calculado, archivado y transferencias atómicas
  entre cuentas (no son ingreso ni gasto).
- **Presupuestos** mensuales por categoría, con gasto real, restante, % utilizado y alertas
  al 80 %, 100 % y excedido. Distribución de referencia 50/30/20 editable.
- **Ahorros y metas** con aportes reservados o transferidos, historial y progreso.
- **Deudas** con pagos que reducen el saldo y generan un gasto pagado enlazado una sola vez,
  historial y próximos vencimientos.
- **Reportes** por mes o año, filtros por categoría y tipo, comparación mensual, balance
  anual, categorías principales y exportación CSV/JSON.
- **Configuración**: categorías (crear, editar, archivar/reactivar), porcentajes 50/30/20,
  respaldos y datos de la identidad anónima.
- **PWA instalable** con manifest, iconos y service worker. Sin sincronización offline.

## Reglas financieras

Están documentadas en `docs/FINANCIAL_RULES.md`. Resumen:

- Dinero en PostgreSQL `numeric(14,2)`; en TypeScript centavos enteros.
- Solo ingresos recibidos y gastos pagados afectan saldos y balance.
- Transferencias: una sola fila atómica; no alteran el patrimonio.
- Ahorro: única fuente = aportes; los transferidos mueven cuentas, los reservados no.
- Deuda pendiente = valor inicial − pagos; cada pago es un gasto pagado enlazado, sin doble
  conteo dentro del mismo reporte.
- Fechas sin hora y “hoy” en `America/Bogota`; los filtros no modifican registros.

## Identidad anónima (limitación importante)

La sesión anónima se guarda en el almacenamiento del navegador mediante el cliente oficial
de Supabase. **No se comparte entre dispositivos** y no se puede recuperar si borras los
datos del sitio, usas modo incógnito o cambias de navegador. Para uso multidispositivo se
necesitaría vincular un método de autenticación (fuera del alcance de esta versión).

Exporta un respaldo con frecuencia desde **Configuración → Respaldos y exportación**.

## Respaldos

1. **JSON completo** desde Configuración (todas las colecciones de datos, sin secretos).
2. **CSV de movimientos** desde Configuración o Reportes (según filtros).
3. **Respaldo de PostgreSQL** con `pg_dump` y la cadena de conexión de
   `Project Settings → Database`:
   ```bash
   pg_dump "postgresql://postgres:CONTRASEÑA@db.TU-PROYECTO.supabase.co:5432/postgres" \
     -Fc -f finanzas-$(date +%F).dump
   ```
   En Windows (PowerShell):
   ```powershell
   pg_dump "postgresql://postgres:CONTRASEÑA@db.TU-PROYECTO.supabase.co:5432/postgres" -Fc -f finanzas.dump
   ```
   No guardes la cadena de conexión en el repositorio.
4. Supabase ofrece respaldos según el plan; no dependas solo de ellos.

## Despliegue en GitHub y Vercel

1. Crea un repositorio en GitHub y sube el proyecto:
   ```bash
   git init
   git add .
   git commit -m "Finanzas personales v1"
   git branch -M main
   git remote add origin https://github.com/TU-USUARIO/TU-REPO.git
   git push -u origin main
   ```
2. En Vercel: **Add New → Project → Import** el repositorio.
3. Framework preset: **Vite**. Build command `npm run build`, output `dist` (ya definidos en
   `vercel.json`, que también incluye la reescritura SPA).
4. En **Settings → Environment Variables** agrega `VITE_SUPABASE_URL` y
   `VITE_SUPABASE_ANON_KEY` para Production y Preview. Redeploy.
5. Abre la URL de Vercel. Debes ver el dashboard (o la guía si faltan variables).

> Las variables `VITE_*` son públicas por diseño; la seguridad real está en RLS y en no
> exponer nunca `service_role`.

## Pruebas y verificación

```bash
npm run typecheck
npm run lint
npm test
npm run test:sql
npm run build
```

Las pruebas unitarias cubren cálculos de ingresos/gastos, saldos, transferencias,
presupuestos y alertas, recurrencias idempotentes, deudas, ahorros, filtros y dinero en
centavos.

`npm run test:sql` ejecuta la migración real sobre PostgreSQL embebido (PGlite) con stubs
mínimos de `auth` y valida 30 comprobaciones: RLS por identidad, semilla inicial,
transferencias, pagos de deuda, aportes de ahorro, eliminaciones atómicas, triggers de
integridad, presupuestos únicos y generación recurrente idempotente. Es una aproximación
local: las RPC y RLS deben confirmarse además en tu proyecto Supabase con
`docs/MANUAL_TESTS.md` (no se declaran verificadas sin ejecutarlas allí).

## Estructura

Consulta `PROJECT_MAP.md` para localizar cada archivo. Reglas para agentes y colaboradores
en `AGENTS.md`.

## Recomendaciones pendientes (fuera de alcance)

- Vincular un método de login para sincronizar varios dispositivos.
- Sincronización offline con cola de mutaciones y resolución de conflictos.
- Agregaciones en servidor (vistas/RPC) si se superan decenas de miles de movimientos.
- Importación de extractos bancarios y presupuestos recurrentes automáticos.
- Pruebas E2E con Playwright contra un proyecto Supabase de staging.
