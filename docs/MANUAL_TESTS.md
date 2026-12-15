# Checklist de pruebas manuales contra Supabase

Estas pruebas requieren un proyecto Supabase real con las migraciones aplicadas y la cuenta
del propietario (`Oscar Casallas`) configurada. No se ejecutaron en este entorno por no
disponer de credenciales del propietario ni secretos administrativos. Marca cada punto solo
cuando lo hayas verificado.

> Antes de empezar, `npm run test:sql` ejecuta las cuatro migraciones reales en PostgreSQL
> embebido (PGlite) y valida RLS, RPC, triggers, seeds idempotentes, quincenas, tarjeta y
> bootstrap de Fase 4 (60 comprobaciones). Es una aproximación local: **no** reemplaza la
> verificación de Auth real, la conversión de la identidad anónima, el hosting de Supabase ni
> el comportamiento entre dispositivos.

## 0. Preparación

```bash
# Variables solo en el entorno local; nunca en el repositorio ni en el frontend.
FINANZAS_PASSWORD=... npm run check:supabase
npm run dev
```

- [ ] La app muestra la pantalla de acceso con usuario, contraseña e Ingresar (sin registro).
- [ ] `npm run check:supabase` confirma sesión autenticada, lecturas de tablas/RPC y esquema
      de Fase 4.
- [ ] En DevTools → Application → Local Storage existe `finanzas-personales-auth` con la
      sesión del propietario (nunca contraseñas).
- [ ] En Supabase, `Authentication → Users` aparece `Oscar Casallas` como cuenta permanente
      con el mismo UUID que tenía la identidad anónima del celular.
- [ ] En `Table Editor`, `profiles.phase4_seeded_at` está marcado y `accounts` contiene X,
      Nequi, Bancolombia, BBVA y Efectivo.

Verificación SQL de RLS:

```sql
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
order by tablename;
-- Todas las tablas deben tener rowsecurity = true.

select tablename, policyname, cmd
from pg_policies
where schemaname = 'public'
order by tablename, cmd;
-- Cada tabla debe tener políticas de select/insert/update/delete por auth.uid().
```

## 1. Aislamiento entre identidades (RLS)

- [ ] En una ventana normal (usuario A), crea una cuenta y un ingreso.
- [ ] Abre una ventana de incógnito (usuario B, nueva identidad) y confirma que el dashboard
      está vacío y no aparecen datos de A.
- [ ] Intenta consultar una tabla de A desde la consola del navegador de B:
      `supabase.from('transactions').select('*')` devuelve `[]`.
- [ ] Comprueba que un `insert` con un `user_id` ajeno es rechazado por RLS.

## 2. Ingresos y gastos

- [ ] Crea un ingreso “esperado”: no aumenta el saldo de la cuenta.
- [ ] Márcalo como recibido: el saldo aumenta exactamente una vez y el ingreso esperado queda en 0.
- [ ] Crea un gasto pendiente: no reduce el saldo; al marcarlo pagado, lo reduce una vez.
- [ ] Edita el valor de un movimiento y verifica el nuevo saldo y balance.
- [ ] Elimina un movimiento y confirma que el saldo se recalcula.

## 3. Cálculo del saldo y transferencias

- [ ] Cuenta A con saldo inicial $500.000; registra ingreso recibido $1.000.000 y gasto
      pagado $300.000 → saldo A = $1.200.000.
- [ ] Transfiere $250.000 de A a B → A = $950.000, B = $250.000.
- [ ] El patrimonio total (A + B) no cambia y la transferencia no aparece como ingreso ni gasto.
- [ ] Intenta transferir a la misma cuenta → la RPC lo rechaza.
- [ ] Archiva B → deja de sumar al patrimonio, pero conserva su saldo e historial.

## 4. Presupuestos y alertas

- [ ] Crea Alimentación $350.000 y registra un gasto pagado de $280.000 → 80 %, alerta.
- [ ] Sube el gasto a $350.000 → 100 %, límite alcanzado.
- [ ] Supera el presupuesto → indicador “Excedido” y restante negativo.
- [ ] Cambia los porcentajes 50/30/20 (deben sumar 100 %) y verifica la referencia.
- [ ] Intenta guardar porcentajes que no sumen 100 → validación.

## 5. Gastos recurrentes idempotentes

- [ ] Crea una plantilla mensual con vencimiento día 31.
- [ ] Genera el mes de febrero → se crea una obligación el 28/29 (según año), pendiente.
- [ ] Pulsa “Generar mes” de nuevo → mensaje de 0 nuevas, sin duplicados en la tabla.
- [ ] Marca la obligación como pagada → no se crea un gasto adicional.
- [ ] Consulta en SQL:
      `select count(*) from transactions where recurring_expense_id is not null and recurrence_key = '2027-02-28';`
      Debe ser 1.

## 6. Deudas

- [ ] Crea una deuda de $2.000.000.
- [ ] Registra un pago de $500.000: el saldo pendiente pasa a $1.500.000 y aparece un gasto
      pagado de $500.000 (“Pago de deudas”).
- [ ] El gasto del período y el saldo pendiente son indicadores distintos; no se duplica el
      pago dentro del mismo reporte.
- [ ] Intenta pagar más que el saldo pendiente → la RPC lo rechaza sin crear registros.
- [ ] Elimina el pago desde Deudas → desaparecen el pago y su gasto; el saldo vuelve a $2.000.000.
- [ ] Intenta borrar el gasto desde el listado general → la app/base lo impide por integridad.

## 7. Ahorros

- [ ] Meta de $1.000.000 con cuenta de ahorro asociada.
- [ ] Aporte reservado de $200.000 → sube el ahorro y el progreso; no mueve saldos.
- [ ] Aporte transferido de $300.000 → mueve $300.000 entre cuentas y el patrimonio total no cambia.
- [ ] El aporte no aparece como ingreso ni como gasto.
- [ ] Elimina el aporte transferido → se elimina la transferencia y los saldos se recalculan.
- [ ] Elimina la meta → se eliminan aportes y transferencias asociadas.

## 8. Filtros y consultas históricas

- [ ] Registra movimientos en enero, febrero y diciembre de 2026/2027.
- [ ] Cambia mes y año en el dashboard: los indicadores y gráficos cambian; las fechas de los
      registros no se modifican.
- [ ] Consulta un año futuro con presupuestos y obligaciones.
- [ ] En Reportes, alterna Mes/Año y filtra por categoría y tipo.

## 9. Reportes y exportación

- [ ] Los totales mensuales coinciden con la tabla de comparación.
- [ ] Exporta CSV: abre el archivo y valida tildes, fechas y valores (BOM UTF-8).
- [ ] Exporta JSON: incluye filtros, totales, categorías, series y movimientos.
- [ ] Descarga el respaldo completo desde Configuración y verifica que contiene las 10
      colecciones de datos (sin credenciales).

## 10. Operaciones atómicas y fallos

- [ ] Con la red desconectada, intenta guardar un movimiento: muestra error y **no** aparece
      como guardado en la lista.
- [ ] Fuerza un fallo en una transferencia (saldo insuficiente no bloquea, pero cuenta
      inexistente sí): no deben quedar filas parciales.
- [ ] Revisa que las RPC figuren con `prosecdef = false` (security invoker):

```sql
select p.proname, p.prosecdef
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'create_transfer','register_debt_payment','delete_debt_payment','delete_debt',
    'register_savings_contribution','delete_savings_contribution','delete_savings_goal',
    'generate_recurring_expenses'
  );
-- Todas deben ser false.
```

## 11. PWA

- [ ] `npm run build && npm run preview` sirve la app con manifest y service worker.
- [ ] El navegador ofrece instalar la aplicación.
- [ ] Al recargar sin conexión se carga el shell; los datos no se muestran hasta recuperar
      conexión (no hay sincronización offline en v1).

## 12. Fase 2: datos iniciales y quincenas

- [ ] En el dashboard o Configuración, pulsa **Cargar mis datos iniciales**.
- [ ] Verifica: 2 ingresos planificados, 5 suscripciones, 3 deudas personales, tarjeta BBVA,
      1 tasa y 3 compras. No debe haber ingresos marcados como recibidos ni obligaciones
      pagadas.
- [ ] Pulsa de nuevo: debe indicar que ya estaban cargados y no duplicar filas.
- [ ] En Supabase, `profiles.phase2_seeded_at` de esa identidad no es nulo.
- [ ] Abre **Mis quincenas**. En diciembre (antes del día 15), la quincena actual es el fin
      de mes de noviembre y cubre el 1–14 de diciembre.
- [ ] Verifica que OpenCode, Movistar y Google One aparecen en el fin de mes anterior; ChatGPT
      y Spotify en la quincena del 15 de diciembre.
- [ ] Genera obligaciones dos veces: no debe duplicar; las nuevas se muestran como pendientes.
- [ ] Cambia una obligación a la otra quincena y comprueba que no cambia su fecha de
      vencimiento ni su valor.
- [ ] Paga una obligación con fecha/valor/cuenta distintos: debe quedar pagada, conservar el
      esperado y no crear un segundo gasto.
- [ ] Crea presupuestos mensuales y asígnalos a cada quincena. Intenta sobre-asignar: la UI
      debe limitarlo.
- [ ] Establece una meta de ahorro después de ver el disponible; no debe autoasignarse el 20%.

## 13. Fase 2: tarjeta de crédito

- [ ] Abre **Tarjeta de crédito**: BBVA Mastercard Gold, corte 30 (por confirmar), pago
      pendiente, capital pendiente $1.077.300.
- [ ] La proyección de 6 ciclos debe mostrar valores cercanos a $205.509 / $192.925 /
      $139.093 y estar marcada como estimada, no como obligación pagada.
- [ ] Configura una fecha de pago (ej. día 15) y un primer extracto; verifica que las cuotas
      aparecen con fecha y se asignan a la quincena correspondiente.
- [ ] Registra una cuota real distinta a la proyectada: el calendario y la tabla deben mostrar
      el valor real; no crea un gasto.
- [ ] Registra un pago de tarjeta con interés incluido: debe crear un gasto pagado y reducir
      solo el capital; el interés no reduce capital. El saldo bancario baja una vez.
- [ ] Intenta un abono a capital mayor al pendiente: debe rechazarse sin registros parciales.
- [ ] Elimina el pago: debe desaparecer el gasto y el capital volver al valor anterior.
- [ ] En el simulador, sin abono adicional A–D deben coincidir. Con abono adicional, B/C/D
      deben reducir meses/intereses frente a A. Cambia el límite mensual y verifica la alerta.
- [ ] Confirma que las compras no aparecen como gastos hasta que se paga la tarjeta.

## 14. Fase 2: calendario y dashboard

- [ ] El calendario muestra ingresos planificados, obligaciones, deudas, cuotas de tarjeta con
      fecha y ahorros; filtra por tipo y por quincena.
- [ ] El dashboard muestra recibido, gastado, disponible, reservado, ahorro y deudas; la
      quincena en curso y los próximos pagos.
- [ ] Cambiar el período del dashboard no altera fechas ni registros.
- [ ] Las acciones rápidas abren el formulario correcto; el gasto cotidiano se guarda con
      fecha automática y quincena correcta.
- [ ] Las cuentas y transferencias siguen funcionando; una transferencia no cambia el
      patrimonio ni se cuenta como gasto.

## 15. Fase 3: experiencia, préstamos, reservas y categorías

Aplica primero `supabase/migrations/20261214120000_phase3_experiencia_reservas.sql`.
`npm run check:supabase` debe mostrar “Esquema de fase 3 completo”, las RPC de préstamo y
borrado seguro disponibles, y las categorías de ingreso `salary`, `other_income`, `loan_income`.
Sin la migración, la app sigue operativa pero reservas, préstamos y borrado seguro quedan
desactivados; no se considera verificada la fase 3 hasta aplicarla.

- [ ] **Navegación**: en escritorio se ven los seis apartados (Inicio, Movimientos,
  Planificación, Deudas, Estadísticas, Configuración). En móvil, la barra inferior no tapa
  botones y “Más” muestra los grupos con enlaces que funcionan.
- [ ] **Inicio**: muestra “Disponible para gastar”, “Saldo en cuentas” y “Reservado”. Verifica
  que `Disponible = saldo real − reservas` y que un gasto ya pagado no se resta dos veces.
  El resumen del mes muestra ingresos, gastos, ahorro y deudas; próximos pagos incluye gastos
  fijos y la cuota de tarjeta; “Mi quincena” enlaza al detalle; solo hay tres acciones
  rápidas (gasto, ingreso, transferencia).
- [ ] **Registrar gasto**: abre el formulario, la fecha es hoy, guarda con valor, descripción,
  categoría y cuenta. No pide campos innecesarios. Si se fuerza un error, el diálogo no se
  cierra y muestra el mensaje.
- [ ] **Registrar ingreso (Salario)**: solo aparecen Salario y Otros ingresos; al escribir
  valor/fecha/nombre/cuenta se guarda, actualiza el saldo de la cuenta y la quincena.
- [ ] **Otros ingresos**: exige “¿De dónde viene este dinero?”; guarda el origen en el
  movimiento y no crea deuda si “Debo devolverlo” está desactivado.
- [ ] **Préstamo recibido**: activa “Debo devolverlo”, guarda y verifica que se crea un
  movimiento con categoría Préstamo recibido + una deuda por el mismo valor; el saldo de la
  cuenta sube, la deuda aparece en Deudas y el préstamo no suma en Ingresos ganados,
  Estadísticas ni distribución por categoría de ingresos.
- [ ] **Transferencia**: origen, destino, valor, fecha y descripción opcional; guarda y
  actualiza ambos saldos sin aparecer en ingresos/gastos.
- [ ] **Categorías (gastos)**: crea una categoría, edítale nombre/color/clasificación,
  archívala (no aparece en formularios nuevos pero conserva histórico) y reactívala. Crea una
  sin uso y elimínala definitivamente. Crea una con movimientos/presupuesto/recurrente y
  elimínala: ofrece reasignar a otra, archivar o cancelar; al reasignar se conservan los
  movimientos y la categoría desaparece. Intenta eliminar una categoría del sistema: se
  rechaza. Los ingresos solo muestran Salario y Otros ingresos, sin “Freelance”.
- [ ] **Reservas entre quincenas**: crea una reserva de $200.000 para el pago de tarjeta de
  enero; asigna $100.000 desde la quincena del 15 de diciembre y $100.000 desde la del 30.
  Debe mostrar Objetivo $200.000, Reservado $200.000, Falta $0. Intenta asignar más: se
  rechaza o limita. Cambia una asignación a 0 y reasígnala: no quedan filas duplicadas.
  Disminuye el objetivo por debajo de lo reservado: se rechaza. Aumenta el objetivo: el
  faltante se recalcula sin duplicar asignaciones. Comprueba que no se crean movimientos ni
  cambian saldos bancarios. La reserva aparece en Mi quincena y “Disponible” baja el objetivo
  completo.
- [ ] **Tarjeta**: la pestaña Resumen muestra saldo pendiente, fecha límite, cuota estimada y
  reserva del próximo pago. “Configurar tarjeta” permite editar banco, nombre, corte, pago,
  tasa mensual/EA, vigencia y confirmación; guardar actualiza la tasa vigente. Compras, Cuotas,
  Simulador y Tasas y pagos están en pestañas secundarias. El botón “Crear reserva para este
  pago” no duplica si ya existe.
- [ ] **Gastos fijos**: aparecen en Planificación → Gastos fijos; conserva ChatGPT, Movistar,
  OpenCode, Spotify y Google One sin duplicarlos; se pueden editar fechas/valores y pagar.
- [ ] **Estadísticas**: filtros por mes/año y categoría; los importes se ven en COP y los
  préstamos no aparecen como ingresos ganados.
- [ ] **Configuración**: accesos a Cuentas, Gastos fijos y Reservas; moneda COP; respaldos e
  identidad siguen funcionando.
- [ ] **Responsive**: prueba Inicio, Registrar movimiento, Reservas, Tarjeta y Configuración
  en ancho móvil (360–430 px). El formulario se desplaza, los botones quedan accesibles y los
  desplegables no tapan el botón de guardar.
- [ ] **Persistencia**: recarga tras cada operación; los datos siguen en Supabase y no hay
  duplicados en reservas, obligaciones ni movimientos.

## 16. Fase 4: autenticación, control real y sincronización

Aplica `supabase/migrations/20261215120000_phase4_control_real.sql` (incremental, no borra
datos). Si la cuenta aún no existe, usa el flujo de conversión desde el celular o
`npm run setup:owner` con secretos administrativos locales.

### Autenticación y migración de identidad

- [ ] Antes de aplicar la migración, anota el UUID y el número de movimientos de la identidad
      anónima del celular.
- [ ] Inicia sesión en el celular con usuario `Oscar Casallas` y una contraseña nueva. Se
      convierte la identidad anónima en permanente conservando UUID y movimientos.
- [ ] Cierra sesión y vuelve a entrar: la sesión persiste tras recargar.
- [ ] Desde el computador inicia sesión con el mismo usuario y contraseña: aparecen los
      mismos ingresos, gastos, cuentas, transferencias, tarjeta, reservas, ahorro y
      estadísticas; no se muestra el formulario de configuración inicial.
- [ ] Registra un gasto en el celular y verifica que aparece en el computador al enfocar o en
      máximo 60 segundos; realiza una transferencia en el computador y verifica el celular.
- [ ] Cambia la contraseña desde Configuración y comprueba que la nueva funciona.
- [ ] Comprueba que Configuración no muestra PWA, identidad anónima, UUID, RLS, COP, zona
      horaria, respaldos ni textos técnicos.
- [ ] Intenta registrarte o crear otra cuenta: no existe esa opción.

### Datos y finanzas

- [ ] Tras el primer login, `bootstrap_phase4_data` se ejecutó una sola vez; recargar no
      duplica filas.
- [ ] Existe el ingreso real del 15/12/2026 por $652.000 y el saldo de la cuenta receptora
      aumentó.
- [ ] Se conservaron los pagos existentes (mamá $50.000, Andrés $20.000, Sharon $65.000,
      Movistar $48.900) y existe Google One pagado el 15/12/2026 por $8.900, sin duplicados.
- [ ] No aparecen deudas de mamá/Andrés como pendientes si su pago ya existe; la única deuda
      personal pendiente es Persona J por $100.000 (visible en Mi quincena).
- [ ] Cuentas X, Nequi, Bancolombia, BBVA y Efectivo muestran saldos derivados de movimientos;
      una transferencia entre cuentas (ej. Nequi → Bancolombia $100.000) mueve ambos saldos y
      no altera el patrimonio ni aparece como ingreso/gasto.
- [ ] Gastos fijos: ChatGPT $21.000 (día 2), Gimnasio $70.000 (día 2), OpenCode $36.000
      (día 1), Movistar $48.900 (día 7), Google One $8.900 (día 13) y Spotify $13.000
      (día 24). Se pueden editar y generan obligaciones pendientes sin duplicarse.
- [ ] Quincena del 15 suma $97.900 de gastos fijos; fin de mes suma $99.900. Con tarjeta
      ($105.000 de referencia) y gasolina ($68.000) la distribución total es $270.900 y
      $272.900 respectivamente.
- [ ] Gasolina muestra presupuesto de $68.000 por quincena; al registrar una compra de
      gasolina el restante baja y no se crea un gasto automático de $68.000.
- [ ] Registrar un ingreso de salario navega a “Distribución de mi quincena” con recibido,
      reservado, pagado y dinero libre; las obligaciones futuras no generan saldo negativo
      artificial ni ingresos automáticos.
- [ ] Ahorro: registrar un aporte manual (ej. $50.000 o $25.000) sin porcentaje obligatorio;
      se muestra separado del dinero libre. Transferir a una cuenta de ahorro propia no es
      gasto.
- [ ] Calendario muestra gastos fijos, tarjeta, gasolina/deudas programadas y quincenas;
      distingue pagado, pendiente, reservado y vencido; al abrir un evento pendiente se puede
      marcar como pagado sin crear un segundo movimiento.

### Tarjeta BBVA

- [ ] Tarjeta “BBVA Mastercard Gold”, BBVA/Mastercard, corte 30, pago 15, corte anterior
      30/11/2026, límite anterior 15/12/2026, próxima corte 30/12/2026 y próximo límite
      15/01/2027; tasa 2,16% mensual / 29,24% E.A.
- [ ] Compras: Boletas Ticketmaster $776.500/6 (07/12/2026), Comida La Capilla $253.000/5
      (11/12/2026) y Gasolina $47.656/4 (11/12/2026). Capital total $1.077.156; gasolina usa
      $47.656 y no $47.800/$12.000.
- [ ] Proyección estimada de 6 meses: $215.197, $211.052, $206.907, $202.760, $186.701,
      $132.210 (diferencias de ±1 peso por redondeo); intereses $77.671; total $1.154.827.
      Debe indicarse que es estimación matemática y no valor certificado por BBVA.
- [ ] Reserva de enero 2027: objetivo $215.197, asignaciones $107.599 (15/12) y $107.598
      (fin de mes). Al completarse muestra “Pago de enero completamente reservado” sin marcar
      la tarjeta como pagada.
- [ ] Registrar un pago real crea un gasto y reduce solo el capital; registrar una cuota real
      del extracto prevalece sobre la proyección sin duplicar intereses/capital.

### Estadísticas e interfaz

- [ ] Estadísticas muestra grupos Suscripciones, Salud y gimnasio, Alimentación, Gasolina y
      transporte, Gastos personales, Deudas y Otros gastos con importe, % sobre ingresos
      reales, comparación mensual y entre quincenas. Suscripciones de diciembre con ChatGPT,
      OpenCode, Spotify y Google One suma $78.900 y el % se calcula sobre ingresos reales.
- [ ] Reservas y gastos pendientes no cuentan como gasto realizado; transferencias no son
      ingreso/gasto; el capital de tarjeta no se mezcla con compras ya contabilizadas.
- [ ] Alertas de presupuesto de gastos personales muestran 80–90 % y dinero restante.
- [ ] Revisa Android (360–430 px) y escritorio: login, Inicio, Movimientos, Mi quincena,
      Tarjeta BBVA, Estadísticas, Calendario y Configuración sin errores de consola ni
      problemas de persistencia.
- [ ] Comprueba el deployment de Vercel con las variables públicas y el login del propietario.

