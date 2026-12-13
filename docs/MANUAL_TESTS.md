# Checklist de pruebas manuales contra Supabase

Estas pruebas requieren un proyecto Supabase real con la migración aplicada y la
autenticación anónima habilitada. No se ejecutaron en este entorno por no disponer de
credenciales. Marca cada punto solo cuando lo hayas verificado.

> Antes de empezar, `npm run test:sql` ejecuta la misma migración en un PostgreSQL
> embebido (PGlite) y ya valida RLS, RPC, triggers e idempotencia (30 comprobaciones). Ese
> test usa stubs de `auth.uid()` y roles; **no** reemplaza la verificación de la
> autenticación anónima real, el hosting de Supabase ni el comportamiento entre navegadores.

## 0. Preparación

```bash
npm run dev
```

- [ ] La app abre directamente en el dashboard sin pedir login.
- [ ] En DevTools → Application → Local Storage existe `finanzas-personales-auth`.
- [ ] En Supabase, `Authentication → Users` muestra un usuario anónimo.
- [ ] En `Table Editor`, `categories` tiene las categorías iniciales y `accounts` la cuenta
      “Efectivo” para ese usuario.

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
