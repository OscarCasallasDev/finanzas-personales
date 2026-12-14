# Finanzas Personales

Aplicación web personal para controlar ingresos, gastos, cuentas, presupuestos, ahorros y
deudas en pesos colombianos (COP). Funciona con autenticación anónima de Supabase: no hay
pantalla de login y los datos se protegen con RLS por identidad.

## Estado de esta entrega

- Aplicación completa en código para los módulos originales, la fase 2 y la fase 3:
  quincenas, presupuestos por período, calendario, tarjeta de crédito, deudas personales,
  simulador, reservas para pagos futuros, préstamos recibidos y gestión segura de categorías.
- Experiencia simplificada en seis apartados: **Inicio, Movimientos, Planificación, Deudas,
  Estadísticas y Configuración**, con navegación inferior en móvil.
- Persistencia real mediante Supabase (sin datos de ejemplo ni simulaciones).
- Los datos financieros iniciales se cargan con una acción manual e idempotente desde la app.
- La interfaz muestra una guía de configuración mientras no existan credenciales.
- Las pruebas de dominio, el build y la suite SQL se ejecutan localmente.
- Las políticas RLS y las funciones atómicas requieren verificación manual adicional contra tu
  proyecto de Supabase (checklist en `docs/MANUAL_TESTS.md`).

## Stack

React 19 · TypeScript estricto · Vite 7 · Tailwind CSS 4 · componentes estilo shadcn/ui
sobre Radix · Lucide · React Hook Form + Zod · TanStack Query 5 · Recharts · date-fns ·
Supabase (PostgreSQL + Auth anónima) · Vitest · PWA (vite-plugin-pwa).

## Requisitos

- Node.js 20 o superior (probado con Node 24) y npm.
- Un proyecto gratuito de Supabase.

> **Importante (fase 3):** las reservas entre quincenas, los préstamos recibidos y la
> eliminación segura de categorías requieren la migración incremental
> `supabase/migrations/20261214120000_phase3_experiencia_reservas.sql`. La app detecta si
> falta (`usePhase3Ready`) y mantiene operativos el resto de módulos; las funciones nuevas se
> activan al aplicarla y recargar. `npm run check:supabase` confirma esquema, RLS y RPC.
> Las migraciones de fases 1 y 2 ya deben estar aplicadas.

## Instalación y conexión de Supabase (paso a paso)

1. **Crea el proyecto.** Entra a <https://supabase.com>, crea una organización/proyecto
   nuevo y guarda la contraseña de la base de datos. Región recomendada: São Paulo.
2. **Habilita la autenticación anónima.** En el panel del proyecto:
   `Authentication → Providers → Anonymous` → activa *Enable anonymous sign-ins* →
   guarda. No actives CAPTCHA para esta app personal.
3. **Aplica las migraciones, en orden.** Abre `SQL Editor → New query` y ejecuta:
   1. `supabase/migrations/20261201090000_init_finanzas.sql` (solo si aún no la aplicaste).
   2. `supabase/migrations/20261212180000_phase2_quincenas_tarjeta.sql` (si aún no la aplicaste).
   3. `supabase/migrations/20261214120000_phase3_experiencia_reservas.sql`.

   **No vuelvas a ejecutar las migraciones ya aplicadas.** La tercera es incremental y agrega
   categorías de ingreso fijas, préstamos, reservas entre quincenas, triggers, RLS y RPC nuevas
   sin borrar movimientos. Reasigna los ingresos que estaban en “Freelance” u otras categorías
   de ingreso a “Otros ingresos” y elimina esas categorías de ingreso obsoletas.
   Alternativa con CLI:
   ```bash
   npm run test:sql        # valida las tres migraciones antes de subirlas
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

- **Navegación en seis apartados**: Inicio, Movimientos (Ingresos, Gastos, Transferencias),
  Planificación (Mi quincena, Gastos fijos, Reservas, Ahorro, Presupuestos, Calendario),
  Deudas (Tarjeta, Deudas personales), Estadísticas y Configuración (Cuentas, Categorías y
  preferencias). En móvil: barra inferior + “Más” agrupado.
- **Inicio** enfocado en decisiones: **Disponible para gastar = saldo real de cuentas −
  reservas vigentes**; resumen compacto del mes (ingresos ganados, gastos, ahorro, deudas),
  próximos pagos, mi quincena y tres acciones rápidas (gasto, ingreso, transferencia).
- **Registrar movimiento** (simplificado): Gasto (valor, fecha de hoy, descripción, categoría,
  cuenta), Ingreso (Salario u Otros ingresos; origen libre obligatorio; casilla “Debo
  devolverlo” que crea préstamo + deuda sin contar como ingreso ganado) y Transferencia
  (origen, destino, descripción opcional). Fecha de hoy por defecto; no cierra si falla.
- **Mis quincenas**: obligaciones del período, reservas para pagos futuros asignadas desde
  cada quincena, plan de ahorro, presupuesto repartido y distribución 50/30/20.
- **Reservas para pagos futuros**: un objetivo (tarjeta, deuda u otro pago) se financia desde
  varias quincenas; muestra reservado y faltante, impide duplicados/excesos y recalcula al
  cambiar el objetivo. Son asignaciones presupuestales, no movimientos ni pagos.
- **Gastos fijos**: página propia en Planificación con plantillas recurrentes, obligaciones
  pendientes, pago real e idempotencia. **Gastos** en Movimientos queda para el día a día.
- **Tarjeta de crédito**: vista simple por pestañas (Resumen, Compras, Cuotas, Simulador,
  Tasas y pagos). Resumen con saldo, fecha límite, cuota estimada y reserva del próximo pago;
  “Configurar tarjeta” edita banco, nombre, corte, pago, tasa mensual/EA, vigencia y
  confirmación. Proyecciones y fórmulas quedan en pestañas secundarias.
- **Ingresos** con estados esperado/recibido, planificación quincenal, filtros y préstamos
  marcados (sin edición/eliminación directa para conservar la deuda asociada).
- **Transferencias** con listado por período, alta y eliminación; no son ingreso ni gasto.
- **Calendario financiero**: ingresos, vencimientos, suscripciones, cuotas de tarjeta con
  fecha, deudas y ahorros; filtros por tipo y quincena.
- **Cuentas** con saldo inicial, saldo actual calculado, archivado y transferencias atómicas.
- **Presupuestos** mensuales por categoría, con gasto real, restante, % utilizado y alertas
  al 80 %, 100 % y excedido; reparto entre las dos quincenas; 50/30/20 editable.
- **Ahorros y metas** con aportes reservados o transferidos, historial y progreso.
- **Deudas personales** con prioridad, abonos/pagos parciales, historial y próximos
  vencimientos; no se mezclan con la tarjeta de crédito.
- **Estadísticas** por mes o año, filtros por categoría y tipo, comparación mensual, balance
  anual, categorías principales y exportación CSV/JSON. Los préstamos no cuentan como ingreso.
- **Configuración**: categorías de gasto (crear, editar, archivar, eliminar con reasignación
  segura o archivo), categorías de ingreso fijas (Salario/Otros ingresos), accesos a cuentas,
  gastos fijos y reservas, moneda COP, porcentajes 50/30/20, respaldos, identidad y carga de
  los datos iniciales.
- **PWA instalable** con manifest, iconos y service worker. Sin sincronización offline.

## Solución de problemas de conexión

Si la app muestra **“Configuración pendiente”**, significa que `isConfigured` es falso:
Vite no encontró `VITE_SUPABASE_URL` y/o `VITE_SUPABASE_ANON_KEY` en el momento del arranque.
No es un error de RLS ni de la base de datos.

1. Confirma que `.env.local` está en la raíz (junto a `package.json`), no vacío y con los
   nombres exactos `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`. Sin `NEXT_PUBLIC_*` (este
   proyecto es Vite) y sin espacios alrededor de `=`.
2. Ejecuta la verificación real (crea una sesión anónima de prueba y solo lee conteos):
   ```bash
   npm run check:supabase
   ```
   Debe mostrar `Sesión anónima`, lecturas de `accounts`, `categories`, `transactions` y la
   RPC `recurring_due_dates`. Una tabla con 0 filas es una conexión válida.
3. Reinicia `npm run dev` después de cambiar `.env.local`.
4. En Vercel, las mismas dos variables deben existir en
   **Project → Settings → Environment Variables** para Production y Preview, y debes generar
   un nuevo deployment si las agregas o cambias. Modificar `.env.local` no actualiza Vercel.
5. Si el deployment ya tiene las variables pero tu navegador sigue mostrando el mensaje,
   puede ser una PWA en caché: prueba en una ventana privada o actualiza/desregistra el
   service worker en DevTools. **No borres los datos del sitio** de un navegador con datos
   financieros: eliminaría la identidad anónima y el acceso a esos registros.

Errores típicos: `Anonymous sign-ins are disabled` (habilitar el proveedor), `Invalid API
key` (clave de otro proyecto o mal copiada), `relation ... does not exist` (migración no
aplicada) o una URL con comillas/espacios.

## Cargar tus datos iniciales

En el dashboard o en **Configuración** aparece la tarjeta **“Cargar mis datos iniciales”**.
Es una acción manual, idempotente y por identidad. Crea:

- 2 ingresos planificados de $500.000 (día 15 y último día), sin marcarlos como recibidos.
- ChatGPT $21.000, Movistar $50.000, OpenCode $36.000, Spotify $13.000 y Google One $20.000,
  con quincena propuesta y obligaciones pendientes del mes actual/siguiente sin duplicados.
- Deudas personales: Persona J $200.000, Mamá $50.000 y Andrés $20.000.
- Tarjeta BBVA Mastercard Gold, tasa 2,10% mensual / 28,31% E.A. (estimada, no confirmada para
  diciembre) y compras Boletas, La Capilla y Gasolina.

No marca nada como pagado ni crea ingresos recibidos. El marcador
`profiles.phase2_seeded_at` impide duplicarla al pulsar de nuevo. **No se ejecuta
automáticamente para otros visitantes**: protege la información personal. Después de cargarla,
revisa fechas y valores y registra los ingresos efectivamente recibidos.

## Tarjeta BBVA: supuestos y datos pendientes

- Corte informado: día 30, **pendiente de confirmar**. Fecha límite de pago: **pendiente**;
  configúrala en la tarjeta para que las cuotas se asignen a una quincena y aparezcan en el
  calendario.
- Compras: Boletas $776.500/6, Restaurante La Capilla $253.000/5 y Gasolina $47.800/4
  (provisional; valor redondeado informado $48.000). Fecha de compra y primer extracto de las
  dos primeras quedan pendientes. Gasolina: 11/12/2026.
- La proyección es una amortización francesa con la tasa configurada. La cuota real del
  extracto prevalece: regístrala por cuota. El simulador asume que el abono extra reduce
  plazo; confirma las condiciones en BBVA.
- Fuentes de referencia: tarifario/simulador y páginas de BBVA Colombia sobre tarjetas,
  fecha de corte/pago y formas de pago; consulta la tasa vigente antes de confirmar.
- El límite mensual de $200.000 para la tarjeta es orientativo y editable; no bloquea pagos.

## Reglas financieras

Están documentadas en `docs/FINANCIAL_RULES.md`. Resumen:

- Dinero en PostgreSQL `numeric(14,2)`; en TypeScript centavos enteros.
- Solo ingresos recibidos y gastos pagados afectan saldos y balance.
- Transferencias: una sola fila atómica; no alteran el patrimonio.
- Quincenas: el pago del 15 cubre del 15 al fin de mes; el de fin de mes cubre los días 1–14
  del mes siguiente. Las reservas no descuentan el banco hasta pagar.
- Disponible quincenal = recibido − gastos pagados − obligaciones pendientes − reservas
  asignadas − reserva de tarjeta − deudas con vencimiento − ahorro aportado.
- Disponible global (Inicio) = saldo real de cuentas − (gastos pendientes + objetivos de
  reserva activos completos + próxima cuota de tarjeta sin objetivo + ahorro aportado). No se
  restan dos veces gastos pagados ni se duplica la reserva automática cuando hay objetivo.
- Préstamos recibidos: suman al saldo de la cuenta y crean una deuda, pero no cuentan como
  ingreso ganado en estadísticas, categorías ni resumen de ingresos.
- Categorías: los ingresos solo usan Salario/Otros ingresos; eliminar una categoría de gasto
  en uso reasigna movimientos, recurrentes y presupuestos, nunca borra movimientos.
- Ahorro: única fuente = aportes; los transferidos mueven cuentas, los reservados no.
- Deuda personal pendiente = valor inicial − pagos; cada pago es un gasto pagado enlazado.
- Tarjeta: compra = deuda (no gasto); pago = gasto real + reducción de capital. Proyecciones e
  intereses estimados no se suman a movimientos reales.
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
npm run check:supabase   # requiere .env.local; verifica auth anónima + lectura real
npm run build
```

Las pruebas unitarias cubren cálculos de ingresos/gastos, saldos, transferencias,
presupuestos, recurrencias, deudas, ahorros, filtros, dinero en centavos, ventanas
quincenales (28/29/30/31 días), disponibilidad/reservas, amortización francesa, fechas de
corte/pago, cuotas reales, escenarios de abonos, préstamos (exclusión de ingreso ganado) y
disponibilidad global/reservas entre quincenas. Actualmente son **69 pruebas**.

`npm run test:sql` ejecuta las tres migraciones sobre PostgreSQL embebido (PGlite) con stubs
mínimos de `auth` y valida **50 comprobaciones**: RLS por identidad, semilla, transferencias,
pagos de deuda, aportes, eliminaciones atómicas, triggers, presupuestos, recurrencias,
datos iniciales idempotentes, pagos de tarjeta, préstamos con deuda asociada, reservas sin
duplicados/excesos y borrado seguro de categorías con reasignación. Es una aproximación
local; confirma además las RPC/RLS en tu proyecto Supabase con `docs/MANUAL_TESTS.md`.

## Estructura

Consulta `PROJECT_MAP.md` para localizar cada archivo. Reglas para agentes y colaboradores
en `AGENTS.md`.

## Recomendaciones pendientes (fuera de alcance)

- Vincular un método de login para sincronizar varios dispositivos.
- Sincronización offline con cola de mutaciones y resolución de conflictos.
- Agregaciones en servidor (vistas/RPC) si se superan decenas de miles de movimientos.
- Importación de extractos bancarios y presupuestos recurrentes automáticos.
- Pruebas E2E con Playwright contra un proyecto Supabase de staging.
