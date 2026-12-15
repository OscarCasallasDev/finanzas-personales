import { readFileSync, readdirSync } from 'node:fs'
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
const userC = '33333333-3333-4333-8333-333333333333'
const userD = '44444444-4444-4444-8444-444444444444'
const userE = '55555555-5555-4555-8555-555555555555'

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

  const migrationFiles = readdirSync('supabase/migrations')
    .filter((file) => file.endsWith('.sql'))
    .sort()
  for (const file of migrationFiles) {
    const sql = readFileSync(`supabase/migrations/${file}`, 'utf8').replace(
      /create extension if not exists pgcrypto;/i,
      '',
    )
    await db.exec(sql)
  }
  ok(`migraciones aplicadas (${migrationFiles.length})`)

  const tables = await count(`
    select count(*) from pg_tables
    where schemaname = 'public' and rowsecurity = true
  `)
  if (tables !== 22) throw new Error(`Se esperaban 22 tablas con RLS y hay ${tables}`)
  ok('RLS en 22 tablas')

  const policies = await count(`select count(*) from pg_policies where schemaname = 'public'`)
  if (policies !== 88) throw new Error(`Se esperaban 88 políticas y hay ${policies}`)
  ok('88 políticas RLS')

  await db.exec(`insert into auth.users(id) values ('${userA}'), ('${userB}'), ('${userC}'), ('${userD}'), ('${userE}');`)
  const seededCategories = await count(
    `select count(*) from public.categories where user_id = '${userA}'`,
  )
  const seededAccounts = await count(
    `select count(*) from public.accounts where user_id = '${userA}'`,
  )
  if (seededCategories !== 16) throw new Error(`categorías semilla: ${seededCategories}`)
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

  const recurringTemplate = await db.query(
    `insert into public.recurring_expenses (name, expected_amount, category_id, account_id, frequency, due_day, start_date)
     values ('Arriendo', 500000, $1, $2, 'monthly', 31, '2027-01-01') returning id`,
    [expenseCategoryId, cashId],
  )
  const recurringId = recurringTemplate.rows[0].id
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
  if (bCategories !== 16) throw new Error(`RLS filtró mal categorías: ${bCategories}`)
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

  // -------------------------------------------------------------------
  // Fase 2: datos iniciales, quincenas y tarjeta
  // -------------------------------------------------------------------
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${userC}', false); set role authenticated;`)

  const seedFirst = await count(`select public.seed_phase2_data()`)
  const seedSecond = await count(`select public.seed_phase2_data()`)
  if (seedFirst !== 1 || seedSecond !== 0) {
    throw new Error(`seed no idempotente: ${seedFirst}/${seedSecond}`)
  }
  ok('seed de datos iniciales idempotente')

  const schedules = await count(`select count(*) from public.income_schedules`)
  const recurring = await count(`select count(*) from public.recurring_expenses`)
  const personalDebts = await count(`select count(*) from public.debts`)
  const cards = await count(`select count(*) from public.credit_cards`)
  const rates = await count(`select count(*) from public.card_interest_rates`)
  const purchases = await count(`select count(*) from public.card_purchases`)
  const priceHistory = await count(`select count(*) from public.recurring_expense_price_history`)
  if (schedules !== 2) throw new Error(`ingresos planificados: ${schedules}`)
  if (recurring !== 5) throw new Error(`recurrentes: ${recurring}`)
  if (personalDebts !== 3) throw new Error(`deudas: ${personalDebts}`)
  if (cards !== 1 || rates !== 1 || purchases !== 3) {
    throw new Error(`tarjeta incompleta: ${cards}/${rates}/${purchases}`)
  }
  if (priceHistory !== 5) throw new Error(`historial de precios: ${priceHistory}`)
  ok('datos iniciales de quincenas, deudas y tarjeta', '2/5/3/1/1/3')

  const seededMarker = await count(
    `select count(*) from public.profiles where id = '${userC}' and phase2_seeded_at is not null`,
  )
  if (seededMarker !== 1) throw new Error('no se marcó phase2_seeded_at')
  const pendingSeed = await count(
    `select count(*) from public.transactions where status = 'pending' and recurring_expense_id is not null`,
  )
  if (pendingSeed < 5) throw new Error(`obligaciones generadas: ${pendingSeed}`)
  const endAssigned = await count(`
    select count(*) from public.transactions
    where pay_period = 'end'
      and period_month = (date_trunc('month', due_date) - interval '1 month')::date
  `)
  if (endAssigned < 1) throw new Error('no se asignaron obligaciones al fin de mes anterior')
  ok('generación de obligaciones con quincena', `${pendingSeed} pendientes`)

  const cardId = (await db.query(`select id from public.credit_cards`)).rows[0].id
  const cardAccount = (await db.query(`select id from public.accounts limit 1`)).rows[0].id
  const capital = await count(
    `select coalesce(sum(capital), 0) from public.card_purchases`,
  )
  if (capital !== 1_077_300) throw new Error(`capital de tarjeta: ${capital}`)

  const cardPayment = (
    await db.query(`select public.register_card_payment($1, 100000, 10000, '2026-12-13', $2, null) as id`, [
      cardId,
      cardAccount,
    ])
  ).rows[0].id
  if (!cardPayment) throw new Error('no se registró el pago de tarjeta')
  const cardExpenses = await count(
    `select count(*) from public.transactions where expense_kind = 'debt' and name like 'Pago tarjeta:%'`,
  )
  const outstanding = await count(`
    select coalesce(sum(capital), 0)
      - coalesce((select sum(principal_amount) from public.card_payments), 0)
    from public.card_purchases
  `)
  if (cardExpenses !== 1 || outstanding !== 987_300) {
    throw new Error(`pago de tarjeta inconsistente: gastos ${cardExpenses}, saldo ${outstanding}`)
  }
  ok('pago de tarjeta con gasto real y reducción de capital', `saldo ${outstanding}`)

  await expectError('abono superior al capital de tarjeta', async () => {
    await db.query(
      `select public.register_card_payment($1, 2000000, 0, '2026-12-14', $2, null)`,
      [cardId, cardAccount],
    )
  })
  await expectError('edición de gasto de pago de tarjeta', async () => {
    await db.query(`update public.transactions set amount = 1 where name like 'Pago tarjeta:%'`)
  })

  await db.query(`select public.delete_card_payment($1)`, [cardPayment])
  const outstandingAfterDelete = await count(`
    select coalesce(sum(capital), 0)
      - coalesce((select sum(principal_amount) from public.card_payments), 0)
    from public.card_purchases
  `)
  const paymentsAfterDelete = await count(`select count(*) from public.card_payments`)
  const cardExpensesAfterDelete = await count(
    `select count(*) from public.transactions where name like 'Pago tarjeta:%'`,
  )
  if (
    outstandingAfterDelete !== 1_077_300 ||
    paymentsAfterDelete !== 0 ||
    cardExpensesAfterDelete !== 0
  ) {
    throw new Error('el pago de tarjeta no se revirtió completo')
  }
  ok('eliminación atómica de pago de tarjeta')

  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${userB}', false); set role authenticated;`)
  const bCards = await count(`select count(*) from public.credit_cards`)
  const bSchedules = await count(`select count(*) from public.income_schedules`)
  if (bCards !== 0 || bSchedules !== 0) {
    throw new Error('RLS de fase 2 filtró mal')
  }
  ok('RLS de tarjeta y quincenas por identidad')

  // -------------------------------------------------------------------
  // Fase 3: categorías de ingreso, préstamos, reservas y borrado seguro
  // -------------------------------------------------------------------
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${userD}', false); set role authenticated;`)

  const incomeCategories = await db.query(
    `select name, system_key from public.categories where kind = 'income' order by name`,
  )
  const incomeKeys = incomeCategories.rows.map((row) => row.system_key).filter(Boolean).sort()
  if (incomeCategories.rows.length !== 3 || incomeKeys.join(',') !== 'loan_income,other_income,salary') {
    throw new Error(`categorías de ingreso inesperadas: ${incomeCategories.rows.map((r) => r.name).join(', ')}`)
  }
  ok('solo Salario, Otros ingresos y Préstamo recibido', '3 categorías de ingreso')

  const accountD = (await db.query(`select id from public.accounts limit 1`)).rows[0].id
  const loanResult = await db.query(
    `select public.register_loan_income(100000, '2026-12-13', 'Préstamo de Ana', $1, 'Ana') as id`,
    [accountD],
  )
  const loanTxId = loanResult.rows[0].id
  const loanTx = (await db.query(
    `select t.is_loan_income, c.system_key, t.amount from public.transactions t
       join public.categories c on c.id = t.category_id where t.id = $1`,
    [loanTxId],
  )).rows[0]
  if (!loanTx || loanTx.is_loan_income !== true || loanTx.system_key !== 'loan_income') {
    throw new Error('el préstamo no quedó marcado como ingreso de préstamo')
  }
  const loanDebt = (await db.query(
    `select name, creditor, initial_amount from public.debts limit 1`,
  )).rows[0]
  if (!loanDebt || loanDebt.creditor !== 'Ana' || Number(loanDebt.initial_amount) !== 100000) {
    throw new Error('el préstamo no creó la deuda asociada')
  }
  ok('préstamo recibido con deuda asociada', '100000 / Ana')

  const target = (await db.query(
    `insert into public.reserve_targets (name, target_amount, due_date, kind)
     values ('Pago futuro', 200000, '2027-01-15', 'other') returning id`,
  )).rows[0].id
  await db.query(
    `insert into public.reserve_allocations (target_id, period_month, period, amount)
     values ($1, '2026-12-01', 'mid', 100000), ($1, '2026-12-01', 'end', 100000)`,
    [target],
  )
  const reserved = await count(
    `select coalesce(sum(amount), 0) from public.reserve_allocations where target_id = '${target}'`,
  )
  if (reserved !== 200000) throw new Error(`reservado: ${reserved}`)
  await expectError('reserva por encima del objetivo', async () => {
    await db.query(
      `insert into public.reserve_allocations (target_id, period_month, period, amount)
       values ($1, '2027-01-01', 'mid', 1000)`,
      [target],
    )
  })
  await expectError('reducir objetivo por debajo de lo reservado', async () => {
    await db.query(`update public.reserve_targets set target_amount = 150000 where id = $1`, [target])
  })
  await expectError('aumentar una reserva por encima del objetivo', async () => {
    await db.query(
      `update public.reserve_allocations set amount = 120000
       where target_id = $1 and period_month = '2026-12-01' and period = 'mid'`,
      [target],
    )
  })
  ok('reservas entre quincenas sin duplicados', '2 asignaciones = 200000')

  const oldCategory = (await db.query(
    `insert into public.categories (name, kind, bucket, color) values ('Temporal', 'expense', 'wants', '#94a3b8') returning id`,
  )).rows[0].id
  const replacement = (await db.query(
    `select id from public.categories where kind = 'expense' and name = 'Otros' limit 1`,
  )).rows[0].id
  const protectedCategory = (await db.query(
    `select id from public.categories where system_key = 'card_payment' limit 1`,
  )).rows[0].id
  await db.query(
    `insert into public.transactions (type, status, name, amount, date, account_id, category_id, expense_kind)
     values ('expense', 'settled', 'Gasto temporal', 1000, '2026-12-10', $1, $2, 'variable')`,
    [accountD, oldCategory],
  )
  const replacementBudget = (await db.query(
    `insert into public.budgets (year, month, category_id, amount) values (2026, 12, $1, 100000) returning id`,
    [replacement],
  )).rows[0].id
  const oldBudget = (await db.query(
    `insert into public.budgets (year, month, category_id, amount) values (2026, 12, $1, 50000) returning id`,
    [oldCategory],
  )).rows[0].id
  await db.query(
    `insert into public.budget_allocations (budget_id, period, amount)
     values ($1, 'mid', 40000), ($2, 'mid', 10000), ($2, 'end', 20000)`,
    [replacementBudget, oldBudget],
  )
  await db.query(
    `insert into public.recurring_expenses (name, expected_amount, category_id, account_id, start_date)
     values ('Recurrente temporal', 5000, $1, $2, '2027-01-01')`,
    [oldCategory, accountD],
  )
  await expectError('eliminar categoría en uso sin reemplazo', async () => {
    await db.query(`select public.delete_category_safely($1, null)`, [oldCategory])
  })
  await db.query(`select public.delete_category_safely($1, $2)`, [oldCategory, replacement])

  const movedTx = await count(
    `select count(*) from public.transactions where category_id = '${replacement}' and name = 'Gasto temporal'`,
  )
  const movedRecurring = await count(
    `select count(*) from public.recurring_expenses where category_id = '${replacement}'`,
  )
  const mergedBudget = Number((await db.query(
    `select amount from public.budgets where id = '${replacementBudget}'`,
  )).rows[0].amount)
  const mergedMid = Number((await db.query(
    `select amount from public.budget_allocations where budget_id = '${replacementBudget}' and period = 'mid'`,
  )).rows[0].amount)
  const mergedEnd = Number((await db.query(
    `select amount from public.budget_allocations where budget_id = '${replacementBudget}' and period = 'end'`,
  )).rows[0].amount)
  const oldCategoryLeft = await count(`select count(*) from public.categories where id = '${oldCategory}'`)
  if (movedTx !== 1 || movedRecurring !== 1 || mergedBudget !== 150000 || mergedMid !== 50000 || mergedEnd !== 20000 || oldCategoryLeft !== 0) {
    throw new Error('la reasignación de categoría no conservó los registros')
  }
  ok('eliminar categoría reasignando movimientos, recurrentes y presupuestos', 'histórico conservado')

  await expectError('eliminar categoría protegida', async () => {
    await db.query(`select public.delete_category_safely($1, null)`, [protectedCategory])
  })
  const unusedCategory = (await db.query(
    `insert into public.categories (name, kind, bucket, color) values ('Sin uso', 'expense', 'wants', '#94a3b8') returning id`,
  )).rows[0].id
  await db.query(`select public.delete_category_safely($1, null)`, [unusedCategory])
  const unusedLeft = await count(`select count(*) from public.categories where id = '${unusedCategory}'`)
  if (unusedLeft !== 0) throw new Error('la categoría sin uso no se eliminó')
  ok('eliminar categoría sin registros', 'definitivo')

  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${userB}', false); set role authenticated;`)
  const bReserves = await count(`select count(*) from public.reserve_targets`)
  const bLoanIncome = await count(`select count(*) from public.transactions where is_loan_income`)
  if (bReserves !== 0 || bLoanIncome !== 0) throw new Error('RLS de fase 3 filtró mal')
  ok('RLS de reservas y préstamos por identidad')

  // -------------------------------------------------------------------
  // Fase 4: configuración automática, cuentas, tarjeta y control real
  // -------------------------------------------------------------------
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${userE}', false); set role authenticated;`)
  const phase4First = await count(`select public.bootstrap_phase4_data()`)
  const phase4Second = await count(`select public.bootstrap_phase4_data()`)
  if (phase4First !== 1 || phase4Second !== 0) {
    throw new Error(`bootstrap fase 4 no idempotente: ${phase4First}/${phase4Second}`)
  }
  ok('bootstrap de fase 4 idempotente')

  const phase4Accounts = await db.query(`select name from public.accounts order by name`)
  const accountNames = phase4Accounts.rows.map((row) => row.name)
  if (accountNames.join('|') !== ['BBVA', 'Bancolombia', 'Efectivo', 'Nequi', 'X'].sort().join('|')) {
    throw new Error(`cuentas fase 4 inesperadas: ${accountNames.join(', ')}`)
  }
  ok('cuentas personales configuradas', accountNames.join(', '))

  const phase4Fixed = await db.query(`
    select r.name, r.expected_amount, r.due_day, r.pay_period
    from public.recurring_expenses r order by r.name
  `)
  const fixedMap = new Map(
    phase4Fixed.rows.map((row) => [
      row.name,
      { amount: Number(row.expected_amount), dueDay: Number(row.due_day), period: row.pay_period },
    ]),
  )
  const expectedFixed = [
    ['ChatGPT', 21000, 2, 'end'],
    ['Gimnasio', 70000, 2, 'end'],
    ['OpenCode', 36000, 1, 'mid'],
    ['Movistar', 48900, 7, 'mid'],
    ['Google One', 8900, 13, 'end'],
    ['Spotify', 13000, 24, 'mid'],
  ]
  for (const [name, amount, dueDay, period] of expectedFixed) {
    const row = fixedMap.get(name)
    if (!row || row.amount !== amount || row.dueDay !== dueDay || row.period !== period) {
      throw new Error(`gasto fijo inesperado: ${name}`)
    }
  }
  if (phase4Fixed.rows.length !== 6) throw new Error(`gastos fijos: ${phase4Fixed.rows.length}`)
  ok('seis gastos fijos con valores y quincenas', 'total 15/30 = 97.900 / 99.900')

  const phase4Card = (await db.query(`
    select statement_day, payment_due_day, statement_confirmed, payment_due_confirmed,
           previous_statement_date, previous_payment_due_date, name, issuer, brand
    from public.credit_cards
  `)).rows[0]
  if (
    !phase4Card ||
    Number(phase4Card.statement_day) !== 30 ||
    Number(phase4Card.payment_due_day) !== 15 ||
    !phase4Card.statement_confirmed ||
    !phase4Card.payment_due_confirmed ||
    phase4Card.name !== 'BBVA Mastercard Gold' ||
    phase4Card.issuer !== 'BBVA' ||
    phase4Card.brand !== 'Mastercard'
  ) {
    throw new Error('configuración de tarjeta BBVA incorrecta')
  }
  const phase4Rate = (await db.query(`
    select monthly_rate, annual_effective_rate, is_confirmed from public.card_interest_rates
  `)).rows[0]
  if (
    Number(phase4Rate.monthly_rate) !== 2.16 ||
    Number(phase4Rate.annual_effective_rate) !== 29.24 ||
    !phase4Rate.is_confirmed
  ) {
    throw new Error('tasa de tarjeta incorrecta')
  }
  const phase4Purchases = await db.query(`
    select name, capital, installments, purchase_date, first_statement_date, bank_installment_amount
    from public.card_purchases order by name
  `)
  const purchaseMap = new Map(
    phase4Purchases.rows.map((row) => [row.name, row]),
  )
  if (
    phase4Purchases.rows.length !== 3 ||
    Number(purchaseMap.get('Boletas Ticketmaster').capital) !== 776500 ||
    Number(purchaseMap.get('Comida La Capilla').capital) !== 253000 ||
    Number(purchaseMap.get('Gasolina').capital) !== 47656 ||
    Number(purchaseMap.get('Gasolina').bank_installment_amount) !== 11914
  ) {
    throw new Error('compras de tarjeta incorrectas')
  }
  const phase4Capital = await count(`select coalesce(sum(capital), 0) from public.card_purchases`)
  if (phase4Capital !== 1_077_156) throw new Error(`capital tarjeta fase 4: ${phase4Capital}`)
  ok('tarjeta BBVA con tasa 2,16% y tres compras exactas', 'capital 1.077.156')

  const phase4Income = await count(`
    select count(*) from public.transactions
    where type = 'income' and status = 'settled' and amount = 652000 and date = '2026-12-15'
  `)
  const phase4Google = await count(`
    select count(*) from public.transactions
    where type = 'expense' and status = 'settled' and amount = 8900 and date = '2026-12-15'
      and name = 'Google One'
  `)
  if (phase4Income !== 1) throw new Error(`ingreso 652000: ${phase4Income}`)
  if (phase4Google !== 1) throw new Error(`Google One: ${phase4Google}`)
  const phase4GooglePending = await count(`
    select count(*) from public.transactions
    where name = 'Google One' and status = 'pending' and due_date = '2026-12-13'
  `)
  if (phase4GooglePending !== 0) throw new Error('Google One quedó pendiente por duplicado')
  ok('ingreso del 15/12 y Google One pagado sin duplicar')

  const phase4Debt = await db.query(`select name, initial_amount from public.debts`)
  if (
    phase4Debt.rows.length !== 1 ||
    phase4Debt.rows[0].name !== 'Persona J' ||
    Number(phase4Debt.rows[0].initial_amount) !== 100000
  ) {
    throw new Error('deuda personal fase 4 incorrecta')
  }
  ok('única deuda personal: Persona J por 100.000')

  const phase4Target = (await db.query(`
    select id, target_amount, kind, due_date from public.reserve_targets where kind = 'card'
  `)).rows[0]
  const phase4Allocations = await db.query(
    `select period, amount from public.reserve_allocations where target_id = $1 order by period`,
    [phase4Target.id],
  )
  const phase4Reserved = Number(phase4Target.target_amount)
  const phase4Allocated = phase4Allocations.rows.reduce((total, row) => total + Number(row.amount), 0)
  if (phase4Reserved !== 215197 || phase4Allocated !== 215197 || phase4Allocations.rows.length !== 2) {
    throw new Error(`reserva de tarjeta: ${phase4Reserved}/${phase4Allocated}`)
  }
  ok('reserva de enero repartida entre dos quincenas', '107.599 + 107.598')

  const phase4GasBudgets = await db.query(`
    select b.year, b.month, b.amount,
           (select coalesce(sum(a.amount), 0) from public.budget_allocations a where a.budget_id = b.id) as allocated
    from public.budgets b
    join public.categories c on c.id = b.category_id
    where c.name = 'Gasolina'
    order by b.year, b.month
  `)
  if (
    phase4GasBudgets.rows.length !== 2 ||
    phase4GasBudgets.rows.some(
      (row) => Number(row.amount) !== 136000 || Number(row.allocated) !== 136000,
    )
  ) {
    throw new Error('presupuesto de gasolina incorrecto')
  }
  ok('gasolina 68.000 por quincena', '2 meses configurados')

  const pendingBefore = await count(`select count(*) from public.transactions where status = 'pending'`)
  const generatedAgain = await count(`select public.ensure_phase4_month(2026, 12)`)
  const pendingAfter = await count(`select count(*) from public.transactions where status = 'pending'`)
  if (pendingBefore === 0 || generatedAgain !== 0 || pendingBefore !== pendingAfter) {
    throw new Error(`obligaciones fase 4 duplicadas: ${pendingBefore}/${generatedAgain}/${pendingAfter}`)
  }
  ok('obligaciones mensuales generadas sin duplicados', `${pendingBefore} pendientes`)

  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${userB}', false); set role authenticated;`)
  const bPhase4Tx = await count(`select count(*) from public.transactions`)
  const bPhase4Reserves = await count(`select count(*) from public.reserve_targets`)
  if (bPhase4Tx !== 0 || bPhase4Reserves !== 0) {
    throw new Error('RLS de fase 4 filtró mal')
  }
  ok('RLS de fase 4 por identidad')
} catch (error) {
  console.error('ERROR FATAL:', error.message)
  results.push({ name: 'ejecución', pass: false, detail: error.message })
} finally {
  const failed = results.filter((result) => !result.pass)
  console.log(`\n${results.length - failed.length}/${results.length} verificaciones correctas`)
  await db.close()
  process.exit(failed.length > 0 ? 1 : 0)
}
