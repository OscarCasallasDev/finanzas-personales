# Reglas financieras canónicas (fase 4)

Este documento define cómo se calcula cada cifra. Si una implementación difiere de estas
reglas, la implementación es el error. Todo cálculo vive en `src/domain/financial.ts`
(frontend, centavos enteros) y las operaciones atómicas en las RPC de
`supabase/migrations/`.

## 1. Unidades y almacenamiento

- PostgreSQL almacena `amount numeric(14,2)` (máximo 999.999.999.999,99 COP).
- TypeScript calcula en **centavos enteros** (`amountCents`). Nunca se suman números
  decimales en coma flotante.
- Al mostrar: `Intl.NumberFormat('es-CO', { currency: 'COP' })` → `$ 1.250.000`.
- Entrada: se aceptan `1.250.000` y `1.250.000,50`; el punto es separador de miles.

## 2. Clasificación de movimientos

`transactions.type` ∈ `income | expense | transfer`.

- `status = settled`: ingreso recibido, gasto pagado o transferencia ejecutada.
- `status = pending`: ingreso esperado o gasto pendiente de pago (obligación).
- Una transferencia es **una sola fila**: `account_id` (origen) y `transfer_account_id`
  (destino), `status = settled`, sin categoría. No genera ingreso ni gasto.

## 3. Definiciones

| Concepto | Fórmula |
| --- | --- |
| Ingresos reales | Σ `income` con `status = settled` del período |
| Ingresos esperados | Σ `income` con `status = pending` del período (informativo) |
| Gastos reales | Σ `expense` con `status = settled` del período (incluye pagos de deuda) |
| Gastos pendientes | Σ `expense` con `status = pending` del período |
| Balance del período | Ingresos reales − Gastos reales |
| Porcentaje de ahorro | (Aporte de ahorro del período ÷ Ingresos reales) × 100; 0 si no hay ingresos |
| Saldo de cuenta | Saldo inicial + ingresos recibidos − gastos pagados ± transferencias confirmadas |
| Patrimonio líquido | Σ saldos de cuentas activas (las transferencias internas no lo alteran) |
| Deuda pendiente | `initial_amount` − Σ pagos registrados de la deuda |
| Ahorro acumulado | Σ aportes registrados en metas (reservado + transferido) |

Filtro temporal: se compara el prefijo `YYYY-MM` o `YYYY` de `date`, sin convertir zonas.
Un movimiento pertenece al período de su fecha original, siempre.

## 4. Ingresos

- Solo `settled` aumenta el saldo de la cuenta destino.
- Un ingreso `pending` aparece en previsiones, no en balance ni en saldo disponible.
- Marcar como recibido (`settled`) es lo que lo incorpora al saldo. No se crea un segundo
  registro al confirmarlo.
- Categorías de ingreso visibles: **Salario** y **Otros ingresos**. "Otros ingresos" exige
  origen libre (se guarda en `description`). No se pueden crear categorías de ingreso nuevas.
- Un **préstamo recibido** es una entrada de dinero con obligación asociada:
  `register_loan_income` crea el ingreso (`is_loan_income = true`, categoría interna
  `loan_income`) y una deuda por el mismo valor. Solo se crea si el usuario marca que debe
  devolverlo. El dinero suma al saldo de la cuenta, pero **no** cuenta como ingreso ganado en
  resúmenes, estadísticas ni distribución por categorías.

## 5. Gastos fijos y recurrentes

- Plantilla en `recurring_expenses` (valor esperado, frecuencia, día de vencimiento,
  cuenta, categoría). Las ocurrencias son `transactions` con `expense_kind = 'fixed'`
  y `recurring_expense_id` + `recurrence_key` (`YYYY-MM-DD`).
- Índice único `(user_id, recurring_expense_id, recurrence_key)` ⇒ la generación es
  **idempotente**: repetirla no duplica obligaciones.
- Cada ocurrencia se paga (pasa a `settled`) o queda `pending`. No se crea un gasto nuevo
  al marcarla pagada.
- Los gastos variables son `expense` con `expense_kind = 'variable'`.

## 6. Transferencias

- Un único registro atómico (RPC `create_transfer`). Descuenta en origen y acredita en
  destino. Nunca se suma a ingresos/gastos ni cambia el patrimonio total.
- No se permiten origen = destino ni montos ≤ 0.

## 7. Presupuestos

- `budgets` único por `(user_id, year, month, category_id)`.
- Gastado = Σ gastos `settled` de esa categoría en ese mes.
- Restante = presupuesto − gastado. Utilizado % = gastado / presupuesto.
- Alertas: ≥ 80 % cerca del límite, ≥ 100 % alcanzado, > 100 % excedido.
- Distribución de referencia 50/30/20 configurable en `budget_settings` (suma 100 %).
  Las categorías de gasto se clasifican en `needs` o `wants`; el 20 % de ahorro se compara
  contra los aportes del período. Es una referencia, no una obligación.

## 8. Ahorro y metas

- `savings_contributions` es la única fuente del ahorro acumulado.
- Aporte **reservado** (`is_transfer = false`): no mueve cuentas, no es gasto ni ingreso.
- Aporte **transferido** (`is_transfer = true`): crea además una transferencia desde una
  cuenta de origen hacia la cuenta de ahorro de la meta. Reduce el saldo de origen y
  aumenta el de destino; el patrimonio no cambia y el ahorro se cuenta una sola vez
  (desde el aporte, no desde la transferencia).
- Saldo restante = objetivo − Σ aportes. El estado `completed` es manual o sugerido al
  alcanzar el 100 %.

## 9. Deudas

- La deuda no se guarda como gasto: es un pasivo. `initial_amount` es el valor inicial.
- Cada pago (RPC `register_debt_payment`) crea **atómica y conjuntamente**:
  1. un `expense` pagado (`expense_kind = 'debt'`, categoría "Pago de deudas"),
  2. una fila en `debt_payments` enlazada a ese movimiento.
- El pago cuenta una sola vez como gasto (flujo de caja) y una sola vez como reducción
  de deuda (pasivo). Nunca se duplica dentro del mismo reporte.
- Saldo pendiente = valor inicial − Σ pagos; no se almacena. El total pagado = Σ pagos.
- Un pago no puede superar el saldo pendiente (validado en la RPC).
- Eliminar el pago (RPC) elimina también su movimiento. No se permite borrar el movimiento
  desde el listado general (integridad referencial).

## 10. Operaciones y consistencia

- RPC atómicas: `create_transfer`, `register_debt_payment`, `delete_debt_payment`,
  `register_savings_contribution`, `delete_savings_contribution`,
  `generate_recurring_expenses`.
- Si una RPC falla, PostgreSQL revierte todo: no quedan registros parciales.
- Saldos de cuentas: se derivan de movimientos (no hay columna de saldo actual). Única
  fuente de verdad = `accounts.initial_balance` + movimientos `settled`.
- Ahorro: única fuente = `savings_contributions`. Deuda: única fuente = `debt_payments`.

## 11. Períodos

- Año y mes son dinámicos (2000–2100 en base de datos). Sin valores fijos por año.
- Cambiar de período no altera datos; solo filtra lecturas.
- "Hoy" siempre en `America/Bogota`, representado como fecha sin hora.

## 12. Control quincenal (fase 2)

- Dos pagos por mes: **quincena del 15** (día 15) y **fin de mes** (último día, 28/29/30/31
  según el mes y año bisiesto).
- Ventana de obligaciones: el 15 cubre del día 15 al último día del mes ancla; fin de mes
  cubre los días 1 a 14 del mes siguiente. El mes ancla es el mes del pago.
- Cada movimiento de ingreso/gasto guarda `pay_period` y `period_month` (día 1 del mes
  ancla). Si faltan, se derivan de la fecha: día ≥ 15 → quincena 15; día ≤ 14 → fin de mes
  del mes anterior. Un ingreso del último día se clasifica como fin de mes.
- Una obligación puede moverse de quincena sin cambiar su fecha de vencimiento; se actualizan
  `pay_period` y `period_month`.
- **Ingreso esperado** = suma de `income_schedules` activos cuyo día de pago cae en la
  quincena (o ingresos pendientes si no hay planificación). No es dinero recibido.
- **Dinero disponible de la quincena** =
  ingresos recibidos − gastos pagados − obligaciones pendientes − reservas asignadas a la
  quincena − reserva de tarjeta − deudas personales con vencimiento en la ventana − aportes
  de ahorro. Los ingresos recibidos incluyen préstamos para el efectivo disponible, pero los
  préstamos no cuentan como ingreso ganado en estadísticas.
  Las obligaciones pendientes son reservas virtuales: no modifican el saldo bancario hasta
  pagarse. Una transferencia interna no es ingreso/gasto. Los aportes de ahorro se descuentan
  una sola vez (sean reservados o transferidos).
- **Comprometido** = obligaciones pendientes + reservas asignadas + reserva de tarjeta +
  deudas con vencimiento. **Reservado** = comprometido + ahorro del período.
- Si existe una reserva explícita de tarjeta o de deuda, la reserva automática de ese tipo se
  omite para no contar dos veces el mismo compromiso.
- Los presupuestos mensuales se reparten con `budget_allocations` (quincena 15 / fin de mes).
  Una asignación no puede superar lo que queda del presupuesto mensual en la UI; el gasto se
  imputa a la quincena del movimiento.
- La meta de ahorro es explícita (`pay_period_plans.planned_savings`). Nunca se asigna
  automáticamente el 20%: primero se muestran obligaciones y disponible.
- Los gastos fijos generan una sola ocurrencia por plantilla y fecha (clave de recurrencia
  única). Al pagar se guardan fecha real, valor real y cuenta; el esperado queda en
  `expected_amount`. No se crea otro movimiento.

## 13. Tarjeta de crédito (fase 2 y fase 4)

- Una compra de tarjeta es una **deuda**, no un gasto de efectivo. No se inserta en
  `transactions` al comprarla.
- **Proyección Fase 4 (BBVA):** capital fijo por cuota e interés sobre el saldo pendiente.
  `capital_cuota = round(capital / n)` al peso; `interés = round(saldo × i)` con
  `i = tasa mensual / 100`; `pago = capital_cuota + interés`. La última cuota ajusta el
  capital restante para que la suma sea exactamente el capital de la compra. Redondeo uniforme
  al peso colombiano (100 centavos). `buildAmortizationSchedule` francesa se conserva solo
  para el simulador de abonos.
- Configuración inicial automática (`bootstrap_phase4_data`): BBVA Mastercard Gold, corte
  día 30, pago día 15 del mes siguiente, corte anterior 2026-11-30, límite anterior
  2026-12-15, próxima corte 2026-12-30 y límite 2027-01-15. Tasa mensual 2,16% y efectiva
  anual 29,24%, vigente desde 2026-11-01, confirmada.
- Compras iniciales con primer extracto 2026-12-30: Boletas Ticketmaster $776.500/6
  (2026-12-07), Comida La Capilla $253.000/5 (2026-12-11) y Gasolina $47.656/4 (2026-12-11,
  capital real exacto; no $47.800 ni cuota redondeada $12.000). Capital total $1.077.156.
- Proyección de referencia con tasa 2,16%: ene $215.197, feb $211.052, mar $206.907,
  abr $202.760, may $186.701, jun $132.210. Intereses estimados $77.671; total proyectado
  $1.154.827. Son estimaciones matemáticas (diferencias de ±1 peso por redondeo), **no**
  valores certificados por BBVA.
- **Proyección ≠ realidad.** Los valores reales facturados por cuota se guardan en
  `card_installment_actuals` y prevalecen sobre la proyección. Si el banco cambia la cuota,
  el dato real manda; no se vuelven a sumar intereses estimados sobre un extracto real ni se
  cuenta dos veces el capital.
- **Pago de tarjeta**: RPC atómica crea un gasto pagado (salida real de efectivo) y una fila
  en `card_payments`; solo la porción de capital reduce el capital pendiente. El interés
  pagado se registra aparte y no reduce capital. Eliminar el pago revierte ambos registros.
- **Reserva recomendada** (`reserve_targets` + `reserve_allocations`): el pago proyectado de
  enero 2027 ($215.197) se reparte entre las dos quincenas de diciembre de 2026:
  $107.599 (quincena 15) y $107.598 (fin de mes). Es editable. Estar completamente reservado
  no marca la tarjeta como pagada; solo el pago real cambia la obligación.
- Los escenarios A–D del simulador son proyecciones separadas del capital pendiente real.

## 14. Datos iniciales y calendario

- `seed_phase2_data` es la carga histórica manual e idempotente (marcador
  `profiles.phase2_seeded_at`). Se conserva por compatibilidad.
- `bootstrap_phase4_data` es la configuración automática e idempotente del propietario
  (`profiles.phase4_seeded_at`). No borra movimientos, no duplica pagos existentes y solo
  inserta lo que falta:
  - cuentas X, Nequi, Bancolombia, BBVA y Efectivo (saldo inicial 0; sin inventar saldos);
  - gastos fijos: ChatGPT $21.000 día 2 (fin de mes), Gimnasio $70.000 día 2 (fin de mes),
    OpenCode $36.000 día 1 (quincena 15), Movistar $48.900 día 7 (quincena 15),
    Google One $8.900 día 13 (fin de mes), Spotify $13.000 día 24 (quincena 15);
  - gasto real del ingreso recibido del 2026-12-15: $652.000; y Google One pagado el
    2026-12-15 por $8.900 (si ya existe, no se duplica ni se crea otro pendiente);
  - única deuda personal pendiente: Persona J por $100.000. Si las deudas semilla Mamá/Andrés
    ya tienen un gasto pagado asociado, se vinculan sin crear movimientos nuevos;
  - tarjeta BBVA y reservas de la sección 13;
  - presupuesto de gasolina: $136.000 mensuales repartidos $68.000 en cada quincena.
- `ensure_phase4_month(year, month)` es idempotente: crea el presupuesto de gasolina del mes
  si falta y genera las obligaciones recurrentes del mes sin duplicar claves existentes.
- No se crean ingresos automáticos para próximas quincenas ni se marcan obligaciones como
  pagadas sin registro real (salvo el Google One confirmado por el propietario).
- El calendario combina ingresos planificados/recibidos, gastos y obligaciones, deudas,
  cuotas de tarjeta con fecha, ahorros y reservas; distingue pagado, pendiente, reservado y
  vencido. Permite pagar una obligación pendiente reutilizando su mismo movimiento (no crea
  un gasto nuevo).

## 15. Redondeo y pruebas

- Centavos enteros en TypeScript; `numeric(14,2)` en PostgreSQL; redondeo al peso en cuotas de
  tarjeta (`roundToPeso`). No se suman intereses proyectados a movimientos reales.
- Las pruebas unitarias cubren quincenas, meses de 28/29/30/31 días, disponibilidad, reservas,
  presupuestos, proyección de tarjeta con capital fijo y tasa 2,16% (seis meses, $77.671 de
  intereses), fechas de corte/pago, abonos, escenarios, préstamos, grupos de estadísticas y
  disponibilidad global.
- La suite SQL (60 comprobaciones) valida RLS, RPC, triggers, seeds idempotentes, tarjeta,
  generación recurrente, préstamos, reservas entre quincenas, borrado seguro de categorías y
  bootstrap de Fase 4 (cuentas, gastos fijos, tarjeta, ingreso, Google One, deuda Persona J,
  reserva de tarjeta y gasolina).

## 16. Fase 3: disponibilidad global, reservas y categorías

- **Disponible global** (Inicio) = saldo real de todas las cuentas activas − reservas
  vigentes. Las reservas vigentes son:
  1. gastos con estado `pending` (no pagados; los pagados ya están en el saldo real),
  2. objetivos de reserva activos por su monto completo,
  3. próxima cuota estimada de tarjetas sin objetivo de reserva activo,
  4. aportes de ahorro acumulados (transferidos o reservados).
  No se restan dos veces gastos ya pagados ni la reserva parcial de un objetivo: el objetivo
  completo es el compromiso; "Falta reservar" es solo seguimiento.
- **Reservas para pagos futuros** (`reserve_targets` + `reserve_allocations`): una obligación
  futura se financia desde una o varias quincenas. Cada asignación es única por objetivo,
  mes ancla y quincena; la suma de asignaciones no puede superar el objetivo. Las reservas son
  asignaciones presupuestales: no crean movimientos, no mueven saldos y no son pagos. Si cambia
  el monto del objetivo, el faltante se recalcula sin duplicar asignaciones; no se puede
  reducir el objetivo por debajo de lo ya reservado. Un objetivo de tarjeta activo reemplaza la
  reserva automática de esa tarjeta.
- **Categorías**: las de ingreso son fijas (Salario, Otros ingresos y la interna de préstamos).
  Las de gasto se pueden crear, editar, archivar y eliminar. Archivar conserva el historial y
  oculta la categoría en formularios nuevos. Eliminar una categoría usada exige reasignar sus
  movimientos, gastos fijos y presupuestos (fusionando asignaciones) a otra categoría del mismo
  tipo; nunca elimina movimientos. Las categorías del sistema (`debt_payment`, `card_payment`,
  `salary`, `other_income`, `loan_income`) están protegidas.

## 17. Fase 4: control real, gasolina, ahorro y estadísticas

- **Presupuesto quincenal automático:** al recibir un ingreso se muestra “Distribución de mi
  quincena” con recibido, reservado, pagado y libre. La distribución habitual de gastos fijos
  es: quincena del 15 → Movistar $48.900 + Spotify $13.000 + OpenCode $36.000 = $97.900;
  fin de mes → ChatGPT $21.000 + Google One $8.900 + Gimnasio $70.000 = $99.900. A ello se
  suman la reserva de tarjeta ($105.000 de referencia por quincena, editable vía objetivo) y
  gasolina ($68.000 por quincena). Las excepciones pagadas fuera de su quincena quedan como
  gastos reales y no se vuelven a descontar del siguiente período.
- **Dinero disponible** = saldo real de cuentas − reservas vigentes. No se restan dos veces
  gastos ya pagados ni obligaciones reservadas. Las reservas no son gastos reales.
- **Gasolina:** presupuesto de $68.000 por quincena (`budgets` + `budget_allocations`). Las
  compras reales se registran como gasto y reducen el restante; no se crea un gasto automático.
- **Ahorro flexible:** sin porcentaje obligatorio. Los aportes y metas son manuales y se
  muestran separados del dinero libre. Transferir a una cuenta de ahorro propia es una
  transferencia entre cuentas, no un gasto ni un ingreso.
- **Estadísticas:** grupos Suscripciones, Salud y gimnasio, Alimentación, Gasolina y
  transporte, Gastos personales, Deudas y Otros gastos. Importe = gastos `settled` del mes por
  categoría; porcentaje = importe ÷ ingresos reales recibidos del mes (excluye préstamos); se
  compara con el mes anterior y se separa entre las dos quincenas. Las reservas, pendientes,
  transferencias y capital de tarjeta no se cuentan como gasto.

