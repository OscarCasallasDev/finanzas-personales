import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'

/**
 * Valida la migración real en PostgreSQL embebido (PGlite).
 * - Crea stubs mínimos de `auth` (schema, auth.users, auth.uid() y roles) porque Supabase
 *   no está disponible en el entorno local.
 * - Omite `create extension pgcrypto` (Supabase la incluye; gen_random_uuid es nativo).
 * - No sustituye el checklist de docs/MANUAL_TESTS.md contra Supabase real.
 */

const db = new PGlite()
const results = []

function ok(name, detail = '') {
  results.push({ name, pass: true, detail })
  console.log(`PASS ${name}${detail ? ` — ${detail}` : ''}`)
}
function fail(name, error) {
  results.push({ name, pass: false, detail: String(error) })
  console.log(`FAIL ${name} — ${error}`)
}
async function expectError(name, fn) {
  try {
    await fn()
    fail(name, 'se esperaba un error y no ocurrió')
  } catch (error) {
    ok(name, error.message.split('\n')[0])
  }
}
async function count(sql) {
  const { rows } = await db.query(sql)
  return Number(Object.values(rows[0])[0])
}

const userA = '11111111-1111-4111-8111-111111111111'
const userB = '22222222-2222-4222-8222-222222222222'

try {
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create schema auth;
    create table auth.users (id uuid primary key);
    create or replace function auth.uid()
    returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema auth to authenticated;
    grant execute on function auth.uid() to authenticated;
  `)
  ok('stubs de auth')

  const migration = readFileSync(
    'supabase/migrations/20261201090000_init_finanzas.sql',
    'utf8',
  ).replace(/create extension if not exists pgcrypto;/i, '')
  await db.exec(migration)
  ok('migración ejecutada')

  const tables = await count(`
    select count(*) from pg_tables
    where schemaname = 'public' and rowsecurity = true
  `)
  if (tables !== 11) throw new Error(`Se esperaban 11 tablas con RLS y hay ${tables}`)
  ok('RLS en 11 tablas')

  await db.exec(`insert into auth.users(id) values ('${userA}'), ('${userB}');`)
  const seededCategories = await count(
    `select count(*) from public.categories where user_id = '${userA}'`,
  )
  const seededAccounts = await count(
    `select count(*) from public.accounts where user_id = '${userA}'`,
  )
  if (seededCategories !== 15) throw new Error(`categorías semilla: ${seededCategories}`)
  if (seededAccounts !== 1) throw new Error(`cuentas semilla: ${seededAccounts}`)
  ok('semilla del nuevo usuario', `${seededCategories} categorías, ${seededAccounts} cuenta`)

  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${userA}', false); set role authenticated;`)

  const accountRows = await db.query(`select id, name from public.accounts order by name`)
  const cashId = accountRows.rows.find((row) => row.name === 'Efectivo').id
  const savings = await db.query(
    `insert into public.accounts (name, type, initial_balance) values ('Ahorros', 'savings', 0) returning id`,
  )
  const savingsId = savings.rows[0].id
  ok('alta de cuenta con RLS', `${cashId.slice(0, 8)}… / ${savingsId.slice(0, 8)}…`)

  const incomeCategory = await db.query(
    `select id from public.categories where user_id = auth.uid() and kind = 'income' limit 1`,
  )
  const expenseCategory = await db.query(
    `select id from public.categories where user_id = auth.uid() and kind = 'expense' and system_key is null limit 1`,
  )
  const incomeCategoryId = incomeCategory.rows[0].id
  const expenseCategoryId = expenseCategory.rows[0].id

  await db.query(
    `insert into public.transactions (type, status, name, amount, date, account_id, category_id)
     values ('income', 'settled', 'Salario', 1000000, '2027-01-05', $1, $2)`,
    [cashId, incomeCategoryId],
  )
  await db.query(
    `insert into public.transactions (type, status, name, amount, date, account_id, category_id, expense_kind)
     values ('expense', 'settled', 'Mercado', 300000, '2027-01-06', $1, $2, 'variable')`,
    [cashId, expenseCategoryId],
  )
  ok('registro de ingreso y gasto')

  await expectError('categoría de gasto en un ingreso', async () => {
    await db.query(
      `insert into public.transactions (type, status, name, amount, date, account_id, category_id)
       values ('income', 'settled', 'Inválido', 1000, '2027-01-07', $1, $2)`,
      [cashId, expenseCategoryId],
    )
  })

  const transferId = await db.query(
    `select public.create_transfer($1, $2, 200000, '2027-01-08', 'Ahorro', null) as id`,
    [cashId, savingsId],
  )
  if (!transferId.rows[0].id) throw new Error('sin id de transferencia')
  ok('transferencia atómica')

  await expectError('transferencia a la misma cuenta', async () => {
    await db.query(`select public.create_transfer($1, $1, 1000, '2027-01-08', null, null)`, [
      cashId,
    ])
  })
  const transferCountAfterError = await count(
    `select count(*) from public.transactions where type = 'transfer'`,
  )
  if (transferCountAfterError !== 1) {
    throw new Error(`la transferencia fallida dejó registros: ${transferCountAfterError}`)
  }
  ok('una transferencia fallida no deja registros parciales')

  const debt = await db.query(
    `insert into public.debts (name, initial_amount, date) values ('Tarjeta', 500000, '2027-01-01') returning id`,
  )
  const debtId = debt.rows[0].id
  const paymentId = await db.query(
    `select public.register_debt_payment($1, 100000, '2027-01-10', $2, null) as id`,
    [debtId, cashId],
  )
  const payment = paymentId.rows[0].id
  const debtTx = await db.query(
    `select transaction_id from public.debt_payments where id = $1`,
    [payment],
  )
  const debtTxId = debtTx.rows[0].transaction_id
  const expenseAfterPayment = await count(
    `select count(*) from public.transactions where id = '${debtTxId}' and expense_kind = 'debt'`,
  )
  if (expenseAfterPayment !== 1) throw new Error('el pago no generó su gasto')
  ok('pago de deuda con gasto enlazado')

  await expectError('pago superior al saldo', async () => {
    await db.query(`select public.register_debt_payment($1, 900000, '2027-01-11', $2, null)`, [
      debtId,
      cashId,
    ])
  })
  const paymentsAfterError = await count(
    `select count(*) from public.debt_payments where debt_id = '${debtId}'`,
  )
  const debtExpensesAfterError = await count(
    `select count(*) from public.transactions where expense_kind = 'debt'`,
  )
  if (paymentsAfterError !== 1 || debtExpensesAfterError !== 1) {
    throw new Error('el pago rechazado dejó registros parciales')
  }
  ok('un pago rechazado no deja registros parciales')

  await expectError('edición de movimiento vinculado', async () => {
    await db.query(`update public.transactions set amount = 1 where id = $1`, [debtTxId])
  })
  await expectError('borrado directo de movimiento vinculado', async () => {
    await db.query(`delete from public.transactions where id = $1`, [debtTxId])
  })

  const goal = await db.query(
    `insert into public.savings_goals (name, target_amount, account_id)
     values ('Fondo', 1000000, $1) returning id`,
    [savingsId],
  )
  const goalId = goal.rows[0].id
  const contributionResult = await db.query(
    `select public.register_savings_contribution($1, 150000, '2027-01-12', $2, null) as id`,
    [goalId, cashId],
  )
  const transferredContributionId = contributionResult.rows[0].id
  const savingsTx = await count(
    `select count(*) from public.transactions where type = 'transfer' and name = 'Aporte: Fondo'`,
  )
  if (savingsTx !== 1) throw new Error('no se creó la transferencia del aporte')
  ok('aporte de ahorro transferido')

  const recurring = await db.query(
    `insert into public.recurring_expenses (name, expected_amount, category_id, account_id, frequency, due_day, start_date)
     values ('Arriendo', 500000, $1, $2, 'monthly', 31, '2027-01-01') returning id`,
    [expenseCategoryId, cashId],
  )
  const recurringId = recurring.rows[0].id
  const firstGeneration = await count(`select public.generate_recurring_expenses(2027, 2)`)
  const secondGeneration = await count(`select public.generate_recurring_expenses(2027, 2)`)
  const occurrences = await count(
    `select count(*) from public.transactions where recurring_expense_id = '${recurringId}'`,
  )
  if (firstGeneration !== 1 || secondGeneration !== 0 || occurrences !== 1) {
    throw new Error(
      `generación no idempotente: ${firstGeneration}/${secondGeneration}/${occurrences}`,
    )
  }
  const dueDate = await db.query(
    `select date from public.transactions where recurring_expense_id = $1`,
    [recurringId],
  )
  const rawDue = dueDate.rows[0].date
  const dueISO = rawDue instanceof Date ? rawDue.toISOString().slice(0, 10) : String(rawDue)
  if (dueISO !== '2027-02-28') {
    throw new Error(`fecha inesperada: ${dueISO}`)
  }
  ok('recurrencia mensual idempotente', 'febrero 2027 → 28')

  await expectError('presupuesto sobre categoría de ingreso', async () => {
    await db.query(
      `insert into public.budgets (year, month, category_id, amount) values (2027, 2, $1, 100000)`,
      [incomeCategoryId],
    )
  })

  await db.query(
    `insert into public.budgets (year, month, category_id, amount) values (2027, 2, $1, 100000)`,
    [expenseCategoryId],
  )
  await expectError('presupuesto duplicado en el mismo mes', async () => {
    await db.query(
      `insert into public.budgets (year, month, category_id, amount) values (2027, 2, $1, 200000)`,
      [expenseCategoryId],
    )
  })
  ok('presupuesto único por mes y categoría')

  const balances = await db.query(`
    select a.name,
           a.initial_balance
           + coalesce(sum(case
               when t.type = 'income' and t.status = 'settled' and t.account_id = a.id then t.amount
               when t.type = 'expense' and t.status = 'settled' and t.account_id = a.id then -t.amount
               when t.type = 'transfer' and t.account_id = a.id then -t.amount
               when t.type = 'transfer' and t.transfer_account_id = a.id then t.amount
               else 0 end), 0) as balance
    from public.accounts a
    left join public.transactions t on t.user_id = a.user_id
    group by a.id, a.name, a.initial_balance
    order by a.name
  `)
  const cashBalance = Number(balances.rows.find((row) => row.name === 'Efectivo').balance)
  const savingsBalance = Number(balances.rows.find((row) => row.name === 'Ahorros').balance)
  if (cashBalance !== 250000) throw new Error(`saldo efectivo: ${cashBalance}`)
  if (savingsBalance !== 350000) throw new Error(`saldo ahorros: ${savingsBalance}`)
  ok('saldos reconstruidos', `efectivo ${cashBalance} / ahorros ${savingsBalance}`)

  await db.query(`select public.delete_debt_payment($1)`, [payment])
  const debtExpenses = await count(`select count(*) from public.transactions where id = '${debtTxId}'`)
  const payments = await count(`select count(*) from public.debt_payments where id = '${payment}'`)
  if (debtExpenses !== 0 || payments !== 0) throw new Error('el pago no se eliminó por completo')
  ok('eliminación atómica del pago de deuda')

  const reservedResult = await db.query(
    `select public.register_savings_contribution($1, 50000, '2027-01-13', null, null) as id`,
    [goalId],
  )
  const reservedId = reservedResult.rows[0].id
  const reservedRow = await db.query(
    `select is_transfer, transaction_id from public.savings_contributions where id = $1`,
    [reservedId],
  )
  if (reservedRow.rows[0].is_transfer || reservedRow.rows[0].transaction_id !== null) {
    throw new Error('un aporte reservado no debe mover cuentas')
  }
  await db.query(`select public.delete_savings_contribution($1)`, [reservedId])
  const reservedGone = await count(
    `select count(*) from public.savings_contributions where id = '${reservedId}'`,
  )
  if (reservedGone !== 0) throw new Error('no se pudo eliminar un aporte reservado')
  ok('aporte reservado y su eliminación')

  await db.query(`select public.delete_savings_contribution($1)`, [transferredContributionId])
  const transfersLeft = await count(
    `select count(*) from public.transactions where type = 'transfer' and name = 'Aporte: Fondo'`,
  )
  if (transfersLeft !== 0) throw new Error('la transferencia del aporte no se eliminó')
  ok('eliminación de aporte transferido y su transferencia')

  const balancesAfter = await db.query(`
    select a.name,
           a.initial_balance
           + coalesce(sum(case
               when t.type = 'income' and t.status = 'settled' and t.account_id = a.id then t.amount
               when t.type = 'expense' and t.status = 'settled' and t.account_id = a.id then -t.amount
               when t.type = 'transfer' and t.account_id = a.id then -t.amount
               when t.type = 'transfer' and t.transfer_account_id = a.id then t.amount
               else 0 end), 0) as balance
    from public.accounts a
    left join public.transactions t on t.user_id = a.user_id
    group by a.id, a.name, a.initial_balance
    order by a.name
  `)
  const cashAfter = Number(balancesAfter.rows.find((row) => row.name === 'Efectivo').balance)
  const savingsAfter = Number(balancesAfter.rows.find((row) => row.name === 'Ahorros').balance)
  if (cashAfter !== 500000 || savingsAfter !== 200000) {
    throw new Error(`saldos tras eliminar aportes: ${cashAfter}/${savingsAfter}`)
  }
  ok('saldos recalculados tras eliminar aportes', `efectivo ${cashAfter} / ahorros ${savingsAfter}`)

  await db.query(`select public.delete_savings_goal($1)`, [goalId])
  const goalsLeft = await count(`select count(*) from public.savings_goals where id = '${goalId}'`)
  if (goalsLeft !== 0) throw new Error('la meta no se eliminó')
  await db.query(`select public.delete_debt($1)`, [debtId])
  const debtLeft = await count(`select count(*) from public.debts where id = '${debtId}'`)
  if (debtLeft !== 0) throw new Error('la deuda no se eliminó')
  ok('eliminación atómica de meta y deuda')

  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${userB}', false); set role authenticated;`)
  const bTransactions = await count(`select count(*) from public.transactions`)
  const bCategories = await count(`select count(*) from public.categories`)
  if (bTransactions !== 0) throw new Error(`RLS filtró mal: ${bTransactions} movimientos`)
  if (bCategories !== 15) throw new Error(`RLS filtró mal categorías: ${bCategories}`)
  await expectError('inserción con user_id ajeno', async () => {
    await db.query(
      `insert into public.accounts (user_id, name, type) values ('${userA}', 'Intruso', 'cash')`,
    )
  })
  ok('aislamiento entre identidades')

  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${userA}', false); set role authenticated;`)
  const ownTransactions = await count(`select count(*) from public.transactions`)
  if (ownTransactions < 4) throw new Error(`usuario A ve ${ownTransactions} movimientos`)
  ok('usuario A conserva sus datos', `${ownTransactions} movimientos`)

  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${userB}', false); set role authenticated;`)
  const leaked = await db.query(
    `select * from public.transactions where id = '${debtTxId}'`,
  )
  if (leaked.rows.length !== 0) throw new Error('RLS filtró mal: se ven movimientos ajenos')
  ok('consulta de registros ajenos filtrada por RLS')
} catch (error) {
  console.error('ERROR FATAL:', error.message)
  results.push({ name: 'ejecución', pass: false, detail: error.message })
} finally {
  const failed = results.filter((result) => !result.pass)
  console.log(`\n${results.length - failed.length}/${results.length} verificaciones correctas`)
  await db.close()
  process.exit(failed.length > 0 ? 1 : 0)
}
