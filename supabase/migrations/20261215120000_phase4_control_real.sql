-- =====================================================================
-- Fase 4: control financiero real, configuración automática y presupuesto quincenal
-- Migración incremental e idempotente. No elimina movimientos ni registros existentes.
-- =====================================================================

alter table public.profiles
  add column if not exists phase4_seeded_at timestamptz;

alter table public.credit_cards
  add column if not exists previous_statement_date date,
  add column if not exists previous_payment_due_date date;

-- ---------------------------------------------------------------------
-- Presupuesto mensual de gasolina y obligaciones recurrentes por mes.
-- Idempotente: crea como máximo un presupuesto de Gasolina por mes y
-- reparte $136.000 entre las dos quincenas ($68.000 cada una).
-- ---------------------------------------------------------------------
create or replace function public.ensure_phase4_month(
  p_year integer,
  p_month integer
)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_category uuid;
  v_budget uuid;
  v_generated integer := 0;
begin
  if v_user is null then
    raise exception 'No hay usuario autenticado.' using errcode = '42501';
  end if;
  if p_year < 2000 or p_year > 2100 or p_month < 1 or p_month > 12 then
    raise exception 'Período inválido.' using errcode = '22023';
  end if;

  select id into v_category
  from public.categories
  where user_id = v_user and kind = 'expense' and name = 'Gasolina'
  limit 1;
  if v_category is null then
    insert into public.categories (user_id, name, kind, bucket, color, is_default)
    values (v_user, 'Gasolina', 'expense', 'needs', '#f59e0b', false)
    on conflict (user_id, kind, name) do nothing;
    select id into v_category
    from public.categories
    where user_id = v_user and kind = 'expense' and name = 'Gasolina'
    limit 1;
  end if;

  if v_category is not null then
    insert into public.budgets (user_id, year, month, category_id, amount)
    values (v_user, p_year, p_month, v_category, 136000)
    on conflict (user_id, year, month, category_id) do nothing;

    select id into v_budget
    from public.budgets
    where user_id = v_user and year = p_year and month = p_month
      and category_id = v_category
    limit 1;

    if v_budget is not null then
      insert into public.budget_allocations (user_id, budget_id, period, amount)
      values
        (v_user, v_budget, 'mid', 68000),
        (v_user, v_budget, 'end', 68000)
      on conflict (budget_id, period) do nothing;
    end if;
  end if;

  v_generated := public.generate_recurring_expenses(p_year, p_month);
  return v_generated;
end;
$$;

-- ---------------------------------------------------------------------
-- Configuración inicial de Fase 4 para la identidad autenticada.
-- Idempotente por profiles.phase4_seeded_at y por claves naturales.
-- No elimina movimientos ni sobrescribe pagos ya confirmados.
-- ---------------------------------------------------------------------
create or replace function public.bootstrap_phase4_data()
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_seeded timestamptz;
  v_today date := (now() at time zone 'America/Bogota')::date;
  v_default_account uuid;
  v_subs uuid;
  v_services uuid;
  v_health uuid;
  v_gas_category uuid;
  v_salary uuid;
  v_category uuid;
  v_recurring uuid;
  v_google_recurring uuid;
  v_card uuid;
  v_rate uuid;
  v_purchase uuid;
  v_target uuid;
  v_tx_id uuid;
  v_card_has_payments boolean := false;
  v_paid_tx uuid;
  v_due date;
  v_period_month date;
  v_period public.pay_period;
  v_key text;
  r record;
  tx record;
  v_debt record;
  v_matched_tx record;
begin
  if v_user is null then
    raise exception 'No hay usuario autenticado.' using errcode = '42501';
  end if;

  select phase4_seeded_at into v_seeded
  from public.profiles where id = v_user;
  if v_seeded is not null then
    return 0;
  end if;

  insert into public.profiles (id) values (v_user)
  on conflict (id) do nothing;
  insert into public.budget_settings (user_id) values (v_user)
  on conflict (user_id) do nothing;

  -- Cuentas personales. Los saldos iniciales quedan en cero: los saldos reales
  -- se calculan únicamente con movimientos y saldos iniciales del usuario.
  insert into public.accounts (user_id, name, type, initial_balance, initial_balance_date)
  values
    (v_user, 'X', 'other', 0, v_today),
    (v_user, 'Nequi', 'nequi', 0, v_today),
    (v_user, 'Bancolombia', 'bank', 0, v_today),
    (v_user, 'BBVA', 'bank', 0, v_today),
    (v_user, 'Efectivo', 'cash', 0, v_today)
  on conflict (user_id, name) do nothing;

  -- Cuenta por defecto: la más usada en movimientos reales; si no hay
  -- movimientos, X; si no, la primera cuenta activa.
  select account_id into v_default_account
  from public.transactions
  where user_id = v_user
  group by account_id
  order by count(*) desc
  limit 1;
  if v_default_account is null then
    select id into v_default_account
    from public.accounts
    where user_id = v_user and is_active and name = 'X'
    limit 1;
  end if;
  if v_default_account is null then
    select id into v_default_account
    from public.accounts
    where user_id = v_user and is_active
    order by created_at asc
    limit 1;
  end if;

  -- Categorías necesarias.
  select id into v_subs from public.categories
   where user_id = v_user and kind = 'expense' and name = 'Suscripciones' limit 1;
  if v_subs is null then
    insert into public.categories (user_id, name, kind, bucket, color, is_default)
    values (v_user, 'Suscripciones', 'expense', 'wants', '#a78bfa', true)
    returning id into v_subs;
  end if;

  select id into v_services from public.categories
   where user_id = v_user and kind = 'expense' and name = 'Servicios' limit 1;
  if v_services is null then
    insert into public.categories (user_id, name, kind, bucket, color, is_default)
    values (v_user, 'Servicios', 'expense', 'needs', '#38bdf8', true)
    returning id into v_services;
  end if;

  select id into v_health from public.categories
   where user_id = v_user and kind = 'expense' and name = 'Salud' limit 1;
  if v_health is null then
    select id into v_health from public.categories
     where user_id = v_user and kind = 'expense' and name = 'Gimnasio' limit 1;
  end if;
  if v_health is null then
    insert into public.categories (user_id, name, kind, bucket, color, is_default)
    values (v_user, 'Salud', 'expense', 'needs', '#fb7185', true)
    returning id into v_health;
  end if;

  select id into v_gas_category from public.categories
   where user_id = v_user and kind = 'expense' and name = 'Gasolina' limit 1;
  if v_gas_category is null then
    insert into public.categories (user_id, name, kind, bucket, color, is_default)
    values (v_user, 'Gasolina', 'expense', 'needs', '#f59e0b', false)
    returning id into v_gas_category;
  end if;

  select id into v_salary from public.categories
   where user_id = v_user and kind = 'income'
     and (system_key = 'salary' or name = 'Salario')
   order by (system_key = 'salary') desc
   limit 1;

  -- Gastos fijos con su distribución quincenal deseada.
  for r in
    select * from (values
      ('ChatGPT', 21000::numeric, 2::int, 'end'::public.pay_period, 'subs', 'Suscripción mensual'),
      ('Gimnasio', 70000::numeric, 2::int, 'end'::public.pay_period, 'health', 'Gimnasio'),
      ('OpenCode', 36000::numeric, 1::int, 'mid'::public.pay_period, 'subs', 'Suscripción mensual'),
      ('Movistar', 48900::numeric, 7::int, 'mid'::public.pay_period, 'services', 'Servicio de telefonía'),
      ('Google One', 8900::numeric, 13::int, 'end'::public.pay_period, 'subs', 'Almacenamiento en la nube'),
      ('Spotify', 13000::numeric, 24::int, 'mid'::public.pay_period, 'subs', 'Suscripción mensual')
    ) as x (name, amount, due_day, pay_period, category_key, description)
  loop
    v_category := case r.category_key
      when 'health' then v_health
      when 'services' then v_services
      else v_subs
    end;

    select id into v_recurring
    from public.recurring_expenses
    where user_id = v_user and name = r.name
    limit 1;

    if v_recurring is null then
      insert into public.recurring_expenses
        (user_id, name, expected_amount, category_id, account_id, frequency, due_day,
         start_date, is_active, description, pay_period)
      values
        (v_user, r.name, r.amount, v_category, v_default_account, 'monthly', r.due_day,
         v_today, true, r.description, r.pay_period)
      returning id into v_recurring;
    else
      update public.recurring_expenses
         set expected_amount = r.amount,
             due_day = r.due_day,
             pay_period = r.pay_period,
             category_id = v_category,
             frequency = 'monthly',
             description = coalesce(description, r.description),
             account_id = coalesce(account_id, v_default_account)
       where id = v_recurring;
    end if;

    if r.name = 'Google One' then
      v_google_recurring := v_recurring;
    end if;

    -- Consolida obligaciones pendientes duplicadas de la misma plantilla y mes
    -- (placeholders generados por versiones anteriores). Nunca toca movimientos
    -- pagados ni registros vinculados a pagos/aportes.
    delete from public.transactions
    where id in (
      select ranked.id
      from (
        select t2.id,
               row_number() over (
                 partition by date_trunc('month', coalesce(t2.due_date, t2.date))
                 order by
                   (extract(day from coalesce(t2.due_date, t2.date))::int = r.due_day) desc,
                   t2.created_at asc,
                   t2.id asc
               ) as rn
        from public.transactions t2
        where t2.user_id = v_user
          and t2.recurring_expense_id = v_recurring
          and t2.status = 'pending'
          and not exists (
            select 1 from public.debt_payments dp where dp.transaction_id = t2.id
          )
          and not exists (
            select 1 from public.savings_contributions sc where sc.transaction_id = t2.id
          )
          and not exists (
            select 1 from public.card_payments cp where cp.transaction_id = t2.id
          )
      ) ranked
      where ranked.rn > 1
    );

    -- Actualiza en sitio las obligaciones pendientes generadas por la semilla
    -- anterior; no toca movimientos ya pagados ni crea duplicados.
    for tx in
      select id, due_date, date
      from public.transactions
      where user_id = v_user and recurring_expense_id = v_recurring and status = 'pending'
      order by coalesce(due_date, date)
    loop
      v_due := date_trunc('month', coalesce(tx.due_date, tx.date))::date
        + (least(
            r.due_day,
            extract(day from (date_trunc('month', coalesce(tx.due_date, tx.date)) + interval '1 month - 1 day'))::int
          ) - 1);
      v_period := r.pay_period;
      if v_period = 'end' and extract(day from v_due)::int <= 14 then
        v_period_month := (date_trunc('month', v_due) - interval '1 month')::date;
      else
        v_period_month := date_trunc('month', v_due)::date;
      end if;
      v_key := to_char(v_due, 'YYYY-MM-DD');

      if not exists (
        select 1 from public.transactions t2
        where t2.user_id = v_user and t2.recurring_expense_id = v_recurring
          and t2.recurrence_key = v_key and t2.id <> tx.id
      ) then
        update public.transactions
           set name = r.name,
               amount = r.amount,
               expected_amount = r.amount,
               due_date = v_due,
               date = v_due,
               pay_period = v_period,
               period_month = v_period_month,
               recurrence_key = v_key,
               category_id = v_category
         where id = tx.id;
      else
        update public.transactions
           set name = r.name,
               amount = r.amount,
               expected_amount = r.amount,
               due_date = v_due,
               date = v_due,
               pay_period = v_period,
               period_month = v_period_month,
               category_id = v_category
         where id = tx.id;
      end if;
    end loop;

    -- Si diciembre de 2026 ya tiene un gasto real pagado que corresponde a esta
    -- plantilla (ej. Movistar pagado como "Pago datos móviles"), vincula ese
    -- movimiento real y retira solo el placeholder pendiente para no duplicar.
    select t.id into v_paid_tx
    from public.transactions t
    where t.user_id = v_user
      and t.type = 'expense'
      and t.status = 'settled'
      and t.date between '2026-12-01' and '2026-12-31'
      and t.amount = r.amount
      and t.recurring_expense_id is null
      and (
        t.name ilike '%' || r.name || '%'
        or (
          r.name = 'Movistar'
          and (
            t.name ilike '%datos%'
            or t.name ilike '%movil%'
            or t.name ilike '%móvil%'
          )
        )
      )
    order by t.date asc, t.created_at asc
    limit 1;

    if v_paid_tx is not null then
      v_due := '2026-12-01'::date
        + (least(
            r.due_day,
            extract(day from ('2026-12-01'::date + interval '1 month - 1 day'))::int
          ) - 1);
      if r.pay_period = 'end' and extract(day from v_due)::int <= 14 then
        v_period_month := '2026-11-01'::date;
      else
        v_period_month := '2026-12-01'::date;
      end if;
      v_key := to_char(v_due, 'YYYY-MM-DD');

      delete from public.transactions p
      where p.user_id = v_user
        and p.recurring_expense_id = v_recurring
        and p.status = 'pending'
        and coalesce(p.due_date, p.date) between '2026-12-01' and '2026-12-31'
        and not exists (select 1 from public.debt_payments dp where dp.transaction_id = p.id)
        and not exists (select 1 from public.savings_contributions sc where sc.transaction_id = p.id)
        and not exists (select 1 from public.card_payments cp where cp.transaction_id = p.id);

      update public.transactions
         set recurring_expense_id = v_recurring,
             recurrence_key = v_key,
             due_date = v_due,
             expected_amount = r.amount,
             category_id = v_category,
             pay_period = r.pay_period,
             period_month = v_period_month
       where id = v_paid_tx
         and not exists (
           select 1 from public.transactions other
           where other.user_id = v_user
             and other.recurring_expense_id = v_recurring
             and other.recurrence_key = v_key
             and other.id <> v_paid_tx
         );
    end if;
  end loop;

  -- Google One pagado el 15 de diciembre de 2026. Si ya existen movimientos
  -- pagados de Google One en diciembre, se vincula ese movimiento sin duplicar.
  select t.id into v_paid_tx
  from public.transactions t
  where t.user_id = v_user
    and t.type = 'expense'
    and t.status = 'settled'
    and t.date between '2026-12-01' and '2026-12-31'
    and t.name ilike 'Google One%'
  order by t.date asc, t.created_at asc
  limit 1;

  select t.id into v_tx_id
  from public.transactions t
  where t.user_id = v_user
    and t.type = 'expense'
    and t.status = 'pending'
    and t.recurring_expense_id = v_google_recurring
    and coalesce(t.due_date, t.date) between '2026-12-01' and '2026-12-31'
  order by coalesce(t.due_date, t.date)
  limit 1;

  if v_paid_tx is not null then
    delete from public.transactions p
    where p.user_id = v_user
      and p.recurring_expense_id = v_google_recurring
      and p.status = 'pending'
      and coalesce(p.due_date, p.date) between '2026-12-01' and '2026-12-31'
      and not exists (select 1 from public.debt_payments dp where dp.transaction_id = p.id)
      and not exists (select 1 from public.savings_contributions sc where sc.transaction_id = p.id)
      and not exists (select 1 from public.card_payments cp where cp.transaction_id = p.id);

    update public.transactions
       set recurring_expense_id = v_google_recurring,
           recurrence_key = '2026-12-13',
           due_date = '2026-12-13',
           expected_amount = 8900,
           category_id = v_subs,
           pay_period = 'mid',
           period_month = '2026-12-01'
     where id = v_paid_tx
       and not exists (
         select 1 from public.transactions other
         where other.user_id = v_user
           and other.recurring_expense_id = v_google_recurring
           and other.recurrence_key = '2026-12-13'
           and other.id <> v_paid_tx
       );
  elsif v_tx_id is not null then
    update public.transactions
       set status = 'settled',
           name = 'Google One',
           amount = 8900,
           expected_amount = 8900,
           date = '2026-12-15',
           paid_date = '2026-12-15',
           pay_period = 'mid',
           period_month = '2026-12-01',
           category_id = v_subs,
           account_id = coalesce(v_default_account, account_id),
           expense_kind = 'fixed',
           description = 'Suscripción mensual'
     where id = v_tx_id;
  else
    insert into public.transactions
      (user_id, type, status, name, amount, date, account_id, category_id, expense_kind,
       description, recurring_expense_id, recurrence_key, due_date, expected_amount,
       paid_date, pay_period, period_month)
    values
      (v_user, 'expense', 'settled', 'Google One', 8900, '2026-12-15',
       v_default_account, v_subs, 'fixed', 'Suscripción mensual', v_google_recurring,
       '2026-12-13', '2026-12-13', 8900, '2026-12-15', 'mid', '2026-12-01');
  end if;

  -- Ingreso real del 15 de diciembre de 2026. No se crean ingresos automáticos.
  if v_salary is not null and not exists (
    select 1 from public.transactions
    where user_id = v_user and type = 'income' and status = 'settled'
      and date = '2026-12-15' and amount = 652000
  ) then
    insert into public.transactions
      (user_id, type, status, name, amount, date, account_id, category_id,
       description, paid_date, pay_period, period_month)
    values
      (v_user, 'income', 'settled', 'Salario quincena del 15 de diciembre', 652000,
       '2026-12-15', v_default_account, v_salary,
       'Salario quincena del 15 de diciembre', '2026-12-15', 'mid', '2026-12-01');
  end if;

  -- Deuda personal actual: solo Persona J por $100.000.
  select * into v_debt
  from public.debts
  where user_id = v_user and name = 'Persona J'
  limit 1;
  if not found then
    insert into public.debts
      (user_id, name, creditor, initial_amount, date, priority, description)
    values
      (v_user, 'Persona J', 'Persona J', 100000, '2026-12-15', 'normal', 'Deuda personal');
  else
    if v_debt.initial_amount = 200000 and not exists (
      select 1 from public.debt_payments where debt_id = v_debt.id
    ) then
      update public.debts set initial_amount = 100000 where id = v_debt.id;
    end if;
  end if;

  -- Si las deudas semilla de Mamá/Andrés ya tienen su gasto pagado registrado,
  -- se vinculan sin crear un movimiento nuevo.
  for v_debt in
    select * from public.debts
    where user_id = v_user and name in ('Mamá', 'Andrés')
  loop
    if not exists (select 1 from public.debt_payments where debt_id = v_debt.id) then
      select t.* into v_matched_tx
      from public.transactions t
      where t.user_id = v_user
        and t.type = 'expense'
        and t.status = 'settled'
        and t.amount = v_debt.initial_amount
        and (
          (v_debt.name = 'Mamá' and (t.name ilike '%mam%' or coalesce(t.description, '') ilike '%mam%'))
          or (v_debt.name = 'Andrés' and (t.name ilike '%andr%' or coalesce(t.description, '') ilike '%andr%'))
        )
        and not exists (select 1 from public.debt_payments dp where dp.transaction_id = t.id)
      order by t.date asc
      limit 1;
      if found then
        insert into public.debt_payments
          (user_id, debt_id, amount, date, account_id, transaction_id, note)
        values
          (v_user, v_debt.id, v_matched_tx.amount, v_matched_tx.date,
           v_matched_tx.account_id, v_matched_tx.id, 'Pago existente vinculado')
        on conflict (transaction_id) do nothing;
      end if;
    end if;
  end loop;

  -- Tarjeta BBVA Mastercard Gold: configuración inicial e historial confirmado.
  select id into v_card
  from public.credit_cards
  where user_id = v_user and (name = 'BBVA Mastercard Gold' or issuer ilike 'BBVA%')
  order by created_at asc
  limit 1;
  if v_card is null then
    insert into public.credit_cards
      (user_id, name, issuer, brand, statement_day, payment_due_day,
       statement_confirmed, payment_due_confirmed, previous_statement_date,
       previous_payment_due_date)
    values
      (v_user, 'BBVA Mastercard Gold', 'BBVA', 'Mastercard', 30, 15,
       true, true, '2026-11-30', '2026-12-15')
    returning id into v_card;
  else
    update public.credit_cards
       set name = 'BBVA Mastercard Gold',
           issuer = 'BBVA',
           brand = 'Mastercard',
           statement_day = 30,
           payment_due_day = 15,
           statement_confirmed = true,
           payment_due_confirmed = true,
           previous_statement_date = coalesce(previous_statement_date, '2026-11-30'),
           previous_payment_due_date = coalesce(previous_payment_due_date, '2026-12-15')
     where id = v_card;
  end if;

  select exists (
    select 1 from public.card_payments where card_id = v_card and user_id = v_user
  ) into v_card_has_payments;

  -- Tasa mensual 2,16% y efectiva anual 29,24%.
  select id into v_rate
  from public.card_interest_rates
  where card_id = v_card and effective_from = '2026-11-01'
  limit 1;
  if v_rate is null then
    insert into public.card_interest_rates
      (user_id, card_id, monthly_rate, annual_effective_rate, effective_from, source, is_confirmed)
    values
      (v_user, v_card, 2.1600, 29.2400, '2026-11-01',
       'BBVA Mastercard Gold · configuración inicial', true)
    returning id into v_rate;
  else
    update public.card_interest_rates
       set monthly_rate = 2.1600,
           annual_effective_rate = 29.2400,
           source = 'BBVA Mastercard Gold · configuración inicial',
           is_confirmed = true
     where id = v_rate;
  end if;

  -- Compras registradas con capital exacto.
  for r in
    select * from (values
      ('Boletas Ticketmaster', 776500::numeric, 6::smallint, '2026-12-07'::date,
       129417::numeric, '%Boletas%'::text, '%Ticketmaster%'::text),
      ('Comida La Capilla', 253000::numeric, 5::smallint, '2026-12-11'::date,
       50600::numeric, '%Capilla%'::text, '%La Capilla%'::text),
      ('Gasolina', 47656::numeric, 4::smallint, '2026-12-11'::date,
       11914::numeric, 'Gasolina%'::text, '%Gasolina%'::text)
    ) as x (name, capital, installments, purchase_date, bank_installment, match_one, match_two)
  loop
    select id into v_purchase
    from public.card_purchases
    where user_id = v_user and card_id = v_card and not is_cancelled
      and (name = r.name or name ilike r.match_one or name ilike r.match_two)
    order by created_at asc
    limit 1;

    if v_purchase is null then
      insert into public.card_purchases
        (user_id, card_id, name, capital, installments, purchase_date, first_statement_date,
         bank_installment_amount, interest_rate_id, notes)
      values
        (v_user, v_card, r.name, r.capital, r.installments, r.purchase_date, '2026-12-30',
         r.bank_installment, v_rate,
         'Proyección estimada con capital fijo e interés mensual del 2,16%; no es un valor certificado por BBVA.');
    elsif not v_card_has_payments then
      update public.card_purchases
         set name = r.name,
             capital = r.capital,
             installments = r.installments,
             purchase_date = r.purchase_date,
             first_statement_date = '2026-12-30',
             bank_installment_amount = r.bank_installment,
             interest_rate_id = v_rate,
             notes = 'Proyección estimada con capital fijo e interés mensual del 2,16%; no es un valor certificado por BBVA.'
       where id = v_purchase;
    else
      update public.card_purchases
         set purchase_date = coalesce(purchase_date, r.purchase_date),
             first_statement_date = coalesce(first_statement_date, '2026-12-30')
       where id = v_purchase;
    end if;
  end loop;

  -- Reserva recomendada del próximo pago de tarjeta (enero 2027) entre las dos
  -- quincenas de diciembre de 2026. Es editable por el usuario.
  select id into v_target
  from public.reserve_targets
  where user_id = v_user and kind = 'card' and linked_id = v_card and is_active
  limit 1;
  if v_target is null then
    insert into public.reserve_targets
      (user_id, name, target_amount, due_date, kind, linked_id, notes)
    values
      (v_user, 'Pago próximo tarjeta BBVA', 215197, '2027-01-15', 'card', v_card,
       'Reserva estimada de la cuota de enero 2027 (proyección matemática, no certificada por BBVA).')
    returning id into v_target;
  else
    -- Corrige el objetivo inicial creado con la proyección anterior solo si aún
    -- no tiene asignaciones que pudieran quedar por encima del nuevo valor.
    if not exists (
      select 1 from public.reserve_allocations where target_id = v_target
    ) then
      update public.reserve_targets
         set name = 'Pago próximo tarjeta BBVA',
             target_amount = 215197,
             due_date = '2027-01-15'
       where id = v_target;
    end if;
  end if;

  insert into public.reserve_allocations (user_id, target_id, period_month, period, amount)
  values
    (v_user, v_target, '2026-12-01', 'mid', 107599),
    (v_user, v_target, '2026-12-01', 'end', 107598)
  on conflict (target_id, period_month, period) do nothing;

  -- Presupuesto de gasolina y obligaciones de diciembre 2026 y enero 2027.
  perform public.ensure_phase4_month(2026, 12);
  perform public.ensure_phase4_month(2027, 1);

  update public.profiles
     set display_name = 'Oscar Casallas',
         phase4_seeded_at = now()
   where id = v_user;

  return 1;
end;
$$;

revoke all on function public.ensure_phase4_month(integer, integer) from public, anon;
revoke all on function public.bootstrap_phase4_data() from public, anon;
grant execute on function public.ensure_phase4_month(integer, integer) to authenticated;
grant execute on function public.bootstrap_phase4_data() to authenticated;
