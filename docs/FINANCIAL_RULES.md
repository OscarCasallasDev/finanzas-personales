# Reglas financieras canónicas (v1)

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
