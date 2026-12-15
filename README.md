# Finanzas Personales

Aplicación web personal para controlar ingresos, gastos, cuentas, quincenas, tarjeta de crédito
y ahorro en pesos colombianos (COP). Usa Supabase como fuente única de verdad, con un único
usuario propietario (`Oscar Casallas`) autenticado por usuario y contraseña. No existe registro
público ni pantalla de configuración técnica para el usuario.

## Estado de la entrega (Fase 4)

- Acceso con **nombre de usuario y contraseña** mediante Supabase Auth. El correo interno que
  usa Auth no se muestra en la interfaz y no hay registro de nuevos usuarios.
- Migración segura de la sesión anónima del celular: al ingresar por primera vez desde ese
  dispositivo, la sesión anónima se convierte en cuenta permanente conservando el mismo UUID y
  sus movimientos. También existe `npm run setup:owner` con credenciales administrativas.
- Experiencia reorganizada: **Inicio, Movimientos, Mi quincena, Tarjeta BBVA, Estadísticas,
  Calendario y Configuración**.
- Distribución quincenal automática al registrar un ingreso, gastos fijos con quincena
  asignada, presupuesto de gasolina de $68.000 por quincena, reserva de tarjeta repartida
  entre quincenas y ahorro manual flexible.
- Tarjeta BBVA Mastercard Gold configurada automáticamente (2,16% mensual, 29,24% E.A., corte
  30, pago 15, tres compras exactas) con proyección de capital fijo e intereses sobre saldo.
- Estadísticas por grupos (Suscripciones, Salud y gimnasio, Alimentación, Gasolina y
  transporte, Gastos personales, Deudas y Otros gastos) con % sobre ingresos reales,
  comparación mensual y por quincena.
- Sincronización entre dispositivos: Supabase es la única fuente de verdad; TanStack Query
  refresca al enfocar, reconectar y cada 60 segundos.
- Configuración sin información técnica: solo categorías, accesos útiles, cambio de contraseña
  y cierre de sesión.

## Stack

React 19 · TypeScript estricto · Vite 7 · Tailwind CSS 4 · componentes estilo shadcn/ui sobre
Radix · Lucide · React Hook Form + Zod · TanStack Query 5 · Recharts · date-fns · Supabase
(PostgreSQL + Auth) · Vitest · PGlite para la suite SQL · PWA (vite-plugin-pwa).

## Variables de entorno: `.env.local` y `.env.example`

- `.env.example` es la plantilla versionada, sin credenciales. Se mantiene para documentar las
  variables que requiere el proyecto.
- `.env.local` es el archivo local real, ignorado por git. Es el que usa Vite.
- Solo se usan `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`. Las variables
  `NEXT_PUBLIC_*` no aplican a este proyecto Vite y fueron eliminadas de `.env.local`.
- Opcional: `VITE_AUTH_EMAIL_DOMAIN` (por defecto `finanzas.local`). El dominio solo forma
  parte del correo interno de Auth y nunca se muestra en la interfaz.
- Nunca guardes `service_role` en `.env.local`, en el frontend ni en el repositorio.

```env
VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_ANON_KEY=tu_clave_anon_publica
```

## Instalación y migraciones

```bash
npm install
npm run dev
```

Aplica las migraciones en orden (con Supabase CLI o SQL Editor):

1. `supabase/migrations/20261201090000_init_finanzas.sql`
2. `supabase/migrations/20261212180000_phase2_quincenas_tarjeta.sql`
3. `supabase/migrations/20261214120000_phase3_experiencia_reservas.sql`
4. `supabase/migrations/20261215120000_phase4_control_real.sql`

La migración de Fase 4 es incremental e idempotente: añade `profiles.phase4_seeded_at` y las
fechas históricas de corte/pago de tarjeta, y crea las RPC `bootstrap_phase4_data` y
`ensure_phase4_month`. No elimina ni reinicia movimientos. La app ejecuta el bootstrap una vez
tras iniciar sesión; para meses nuevos, `ensure_phase4_month` crea el presupuesto de gasolina
y las obligaciones recurrentes sin duplicar.

```bash
npm run test:sql
npx supabase login
npx supabase link --project-ref TU_PROJECT_REF
npx supabase db push --remote
```

> En Supabase CLI v3, `db push` sin `--remote` apunta a la base local (Docker). Si las
> migraciones anteriores se aplicaron manualmente desde el SQL Editor, repara el historial
> una sola vez con `npx supabase migration repair --remote --status applied <versiones>` y
> verifica con `npx supabase migration list --remote`.

## Cuenta del propietario y migración de la identidad anónima

No hay registro público. El propietario se crea/actualiza de una de estas formas:

1. **Desde el celular que ya tiene los movimientos:** inicia sesión con el usuario
   `Oscar Casallas` y la contraseña que elijas. La app detecta la sesión anónima guardada y
   la convierte en cuenta permanente conservando el mismo UUID (método oficial de Supabase
   Auth). Si Supabase exige confirmar el correo interno, usa la opción administrativa.
2. **Migración administrativa segura** (servidor/local, nunca en el frontend):
   ```bash
   # Variables solo en tu entorno local; no se guardan en el repositorio.
   # SUPABASE_SERVICE_ROLE_KEY=...  OWNER_PASSWORD=...  npm run setup:owner
   # Opcional: --user-id <uuid> para indicar la identidad anónima del celular.
   npm run setup:owner
   ```
   El script conserva el UUID, actualiza correo interno y contraseña con `email_confirm`,
   actualiza `profiles.display_name`, verifica el conteo de movimientos antes/después y es
   idempotente. Nunca imprime la contraseña ni la clave administrativa.

Ambos dispositivos consultan el mismo usuario de Supabase y comparten movimientos, cuentas,
reservas, tarjeta y estadísticas.

## Scripts

| Comando | Descripción |
| --- | --- |
| `npm run dev` | Servidor de desarrollo en `http://localhost:5173` |
| `npm run typecheck` | TypeScript estricto sin emitir |
| `npm run lint` | ESLint de todo el proyecto |
| `npm test` | Pruebas unitarias (Vitest) |
| `npm run test:sql` | Migraciones + RLS + RPC sobre PostgreSQL embebido (PGlite) |
| `npm run check:supabase` | Verificación real con `FINANZAS_PASSWORD` en el entorno |
| `npm run setup:owner` | Configura la cuenta del propietario con secretos administrativos |
| `npm run build` | Typecheck + build de producción |
| `npm run preview` | Sirve `dist/` |

## Datos iniciales de Fase 4

Al iniciar sesión por primera vez, `bootstrap_phase4_data` configura sin duplicar:

- Cuentas: **X, Nequi, Bancolombia, BBVA y Efectivo** (saldo inicial 0; los saldos reales se
  calculan con movimientos y saldos iniciales del usuario).
- Gastos fijos: ChatGPT $21.000 (día 2, fin de mes), Gimnasio $70.000 (día 2, fin de mes),
  OpenCode $36.000 (día 1, quincena 15), Movistar $48.900 (día 7, quincena 15), Google One
  $8.900 (día 13, fin de mes) y Spotify $13.000 (día 24, quincena 15).
- Ingreso real del 15/12/2026 por $652.000 y Google One pagado el 15/12/2026 por $8.900, solo
  si no existen ya.
- Deuda personal única: Persona J por $100.000. Los pagos ya registrados a Mamá/Andrés/Sharon
  se conservan; si existen gastos pagados que coinciden, se vinculan sin duplicar.
- Tarjeta BBVA Mastercard Gold: corte anterior 30/11/2026, límite anterior 15/12/2026, próximo
  corte 30/12/2026, próximo límite 15/01/2027, tasa 2,16% mensual / 29,24% E.A.
- Compras: Boletas Ticketmaster $776.500/6, Comida La Capilla $253.000/5 y Gasolina $47.656/4
  (total $1.077.156). Proyección estimada: $215.197 / $211.052 / $206.907 / $202.760 /
  $186.701 / $132.210; intereses $77.671; total $1.154.827. Son estimaciones matemáticas, no
  valores certificados por BBVA; el extracto real tiene prioridad.
- Reserva recomendada de enero 2027: $107.599 (quincena 15/12) + $107.598 (fin de mes) =
  $215.197. Editable y separada del pago real.
- Gasolina: $68.000 por quincena ($136.000 mes). Se reduce con compras reales; no crea gastos.

Los movimientos existentes (pago a mamá $50.000, Andrés $20.000, Sharon $65.000, Movistar
$48.900, etc.) no se eliminan ni se duplican. La migración no inventa saldos ni marca pagos
sin confirmación real.

## Reglas financieras

Documento canónico: `docs/FINANCIAL_RULES.md`.

- Dinero en PostgreSQL `numeric(14,2)`; en TypeScript centavos enteros.
- Disponible global = saldo real de cuentas − reservas vigentes. Gastos pagados y reservas no
  se descuentan dos veces.
- Transferencias internas no son ingreso ni gasto y no cambian el patrimonio.
- Ahorro manual sin porcentaje obligatorio; transferir a cuenta propia es transferencia.
- Tarjeta: compra = deuda; pago = gasto real + reducción de capital; proyecciones ≠ extracto.
- Fechas sin hora; “hoy” en `America/Bogota`.

## Despliegue en Vercel

1. Sube `main` al repositorio conectado a Vercel.
2. Framework **Vite**, build `npm run build`, salida `dist` (`vercel.json` incluye la reescritura
   SPA).
3. En **Settings → Environment Variables** define `VITE_SUPABASE_URL` y
   `VITE_SUPABASE_ANON_KEY` para Production y Preview. Redeploy si cambian.
4. Verifica el login con `Oscar Casallas` y que los datos del celular aparezcan en escritorio.

> Las variables `VITE_*` son públicas por diseño; la seguridad real está en RLS, en la
> autenticación y en no exponer nunca `service_role`.

## Pruebas y verificación

```bash
npm run typecheck
npm run lint
npm test
npm run test:sql
npm run build
FINANZAS_PASSWORD=..."tu_contraseña" npm run check:supabase
```

- `npm test`: 72 pruebas unitarias (dominio, quincenas, tarjeta, reservas, préstamos, insights
  de gasto y dinero).
- `npm run test:sql`: 60 comprobaciones sobre las cuatro migraciones reales en PGlite (RLS,
  RPC atómicas, seeds idempotentes, Fase 4 completa).
- `docs/MANUAL_TESTS.md`: checklist para verificar en Supabase real (RLS, login, dos
  dispositivos, tarjeta y migración de identidad). No sustituye la verificación real.

## Estructura y pendientes

Consulta `PROJECT_MAP.md` para rutas y responsabilidades. Reglas para agentes en `AGENTS.md`.
Pendientes fuera de alcance: sincronización offline con cola de mutaciones, agregaciones en
servidor para volúmenes muy altos, importación de extractos bancarios y E2E con Playwright
contra un Supabase de staging.
