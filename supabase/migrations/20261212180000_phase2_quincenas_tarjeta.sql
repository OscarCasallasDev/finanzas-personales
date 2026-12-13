-- =====================================================================
-- Fase 2: control quincenal, distribución, tarjeta de crédito y deudas
-- Migración incremental. No elimina ni reinicia datos existentes.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Tipos nuevos
-- ---------------------------------------------------------------------
create type public.pay_period as enum ('mid', 'end');
create type public.income_day_rule as enum ('day_15', 'last_day');
create type public.debt_priority as enum ('low', 'normal', 'high', 'urgent');

-- ---------------------------------------------------------------------
-- 2. Ampliaciones de tablas existentes
-- ---------------------------------------------------------------------
alter table public.profiles
  add column phase2_seeded_at timestamptz;

alter table public.transactions
  add column pay_period public.pay_period,
  add column period_month date,
  add column due_date date,
  add column expected_amount numeric(14, 2) check (expected_amount is null or expected_amount > 0),
  add column paid_date date,
  add constraint transactions_period_pair check ((pay_period is null) = (period_month is null)),
  add constraint transactions_user_id_id_key unique (user_id, id);

alter table public.recurring_expenses
  add column pay_period public.pay_period;

update public.recurring_expenses
   set pay_period = case
     when due_day >= 15 then 'mid'::public.pay_period
     else 'end'::public.pay_period
   end
 where pay_period is null;

alter table public.recurring_expenses
  alter column pay_period set default 'mid',
  alter column pay_period set not null;

alter table public.debts
  add column priority public.debt_priority not null default 'normal';

alter table public.budgets
  add constraint budgets_user_id_id_key unique (user_id, id);

-- ---------------------------------------------------------------------
-- 3. Ingresos planificados por quincena
-- ---------------------------------------------------------------------
create table public.income_schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 100),
  amount numeric(14, 2) not null check (amount > 0),
  day_rule public.income_day_rule not null,
  category_id uuid not null,
  account_id uuid not null,
  is_active boolean not null default true,
  start_date date not null default (now() at time zone 'America/Bogota')::date,
  end_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint income_schedules_user_id_id_key unique (user_id, id),
  constraint income_schedules_user_name_key unique (user_id, name),
  constraint income_schedules_dates_check check (end_date is null or end_date >= start_date),
  constraint income_schedules_category_fk foreign key (user_id, category_id)
    references public.categories (user_id, id) on delete restrict,
  constraint income_schedules_account_fk foreign key (user_id, account_id)
    references public.accounts (user_id, id) on delete restrict
);

create index income_schedules_user_idx on public.income_schedules (user_id, is_active);

-- ---------------------------------------------------------------------
-- 4. Planificación por quincena
-- ---------------------------------------------------------------------
create table public.pay_period_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  period_month date not null,
  period public.pay_period not null,
  expected_income_override numeric(14, 2)
    check (expected_income_override is null or expected_income_override >= 0),
  planned_savings numeric(14, 2) not null default 0 check (planned_savings >= 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pay_period_plans_month_first_day
    check (period_month = (date_trunc('month', period_month))::date),
  constraint pay_period_plans_user_period_key unique (user_id, period_month, period)
);

create index pay_period_plans_user_idx on public.pay_period_plans (user_id, period_month);

-- ---------------------------------------------------------------------
-- 5. Distribución de presupuestos por quincena
-- ---------------------------------------------------------------------
create table public.budget_allocations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  budget_id uuid not null,
  period public.pay_period not null,
  amount numeric(14, 2) not null check (amount >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint budget_allocations_budget_period_key unique (budget_id, period),
  constraint budget_allocations_budget_fk foreign key (user_id, budget_id)
    references public.budgets (user_id, id) on delete cascade
);

create index budget_allocations_user_idx on public.budget_allocations (user_id);

-- ---------------------------------------------------------------------
-- 6. Tarjeta de crédito
-- ---------------------------------------------------------------------
create table public.credit_cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 100),
  issuer text not null default 'BBVA',
  brand text not null default 'Mastercard',
  last_four text check (last_four is null or last_four ~ '^[0-9]{4}$'),
  statement_day smallint not null check (statement_day between 1 and 31),
  payment_due_day smallint check (payment_due_day is null or payment_due_day between 1 and 31),
  statement_confirmed boolean not null default false,
  payment_due_confirmed boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint credit_cards_user_id_id_key unique (user_id, id),
  constraint credit_cards_user_name_key unique (user_id, name)
);

create index credit_cards_user_idx on public.credit_cards (user_id, is_active);

create table public.card_interest_rates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  card_id uuid not null,
  monthly_rate numeric(7, 4) not null check (monthly_rate >= 0 and monthly_rate <= 100),
  annual_effective_rate numeric(7, 4)
    check (annual_effective_rate is null or (annual_effective_rate >= 0 and annual_effective_rate <= 1000)),
  effective_from date not null,
  source text,
  is_confirmed boolean not null default false,
  created_at timestamptz not null default now(),
  constraint card_interest_rates_user_id_id_key unique (user_id, id),
  constraint card_interest_rates_card_date_key unique (card_id, effective_from),
  constraint card_interest_rates_card_fk foreign key (user_id, card_id)
    references public.credit_cards (user_id, id) on delete cascade
);

create index card_interest_rates_card_idx on public.card_interest_rates (card_id, effective_from desc);

create table public.card_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  card_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 120),
  capital numeric(14, 2) not null check (capital > 0),
  installments smallint not null check (installments between 1 and 120),
  purchase_date date,
  first_statement_date date,
  bank_installment_amount numeric(14, 2)
    check (bank_installment_amount is null or bank_installment_amount > 0),
  interest_rate_id uuid,
  notes text,
  is_cancelled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint card_purchases_user_id_id_key unique (user_id, id),
  constraint card_purchases_card_fk foreign key (user_id, card_id)
    references public.credit_cards (user_id, id) on delete cascade,
  constraint card_purchases_rate_fk foreign key (user_id, interest_rate_id)
    references public.card_interest_rates (user_id, id) on delete restrict
);

create index card_purchases_card_idx on public.card_purchases (card_id, created_at);

create table public.card_installment_actuals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  purchase_id uuid not null,
  installment_number smallint not null check (installment_number between 1 and 120),
  statement_date date,
  due_date date,
  principal numeric(14, 2) not null default 0 check (principal >= 0),
  interest numeric(14, 2) not null default 0 check (interest >= 0),
  total numeric(14, 2) not null check (total > 0),
  paid_date date,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint card_installment_actuals_purchase_number_key
    unique (purchase_id, installment_number),
  constraint card_installment_actuals_user_id_id_key unique (user_id, id),
  constraint card_installment_actuals_sum_check check (total = principal + interest),
  constraint card_installment_actuals_purchase_fk foreign key (user_id, purchase_id)
    references public.card_purchases (user_id, id) on delete cascade
);

create index card_installment_actuals_user_idx on public.card_installment_actuals (user_id, purchase_id);

create table public.card_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  card_id uuid not null,
  amount numeric(14, 2) not null check (amount > 0),
  principal_amount numeric(14, 2) not null check (principal_amount >= 0),
  interest_amount numeric(14, 2) not null default 0 check (interest_amount >= 0),
  date date not null default (now() at time zone 'America/Bogota')::date,
  account_id uuid not null,
  transaction_id uuid not null,
  note text,
  created_at timestamptz not null default now(),
  constraint card_payments_total_check check (amount = principal_amount + interest_amount),
  constraint card_payments_user_id_id_key unique (user_id, id),
  constraint card_payments_transaction_key unique (user_id, transaction_id),
  constraint card_payments_card_fk foreign key (user_id, card_id)
    references public.credit_cards (user_id, id) on delete restrict,
  constraint card_payments_account_fk foreign key (user_id, account_id)
    references public.accounts (user_id, id) on delete restrict,
  constraint card_payments_transaction_fk foreign key (user_id, transaction_id)
    references public.transactions (user_id, id) on delete restrict
);

create index card_payments_card_date_idx on public.card_payments (card_id, date desc);

-- ---------------------------------------------------------------------
-- 7. Historial de valores de gastos recurrentes
-- ---------------------------------------------------------------------
create table public.recurring_expense_price_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  recurring_expense_id uuid not null,
  previous_amount numeric(14, 2),
  new_amount numeric(14, 2) not null check (new_amount > 0),
  changed_at timestamptz not null default now(),
  constraint recurring_expense_price_history_user_id_id_key unique (user_id, id),
  constraint recurring_expense_price_history_expense_fk foreign key (user_id, recurring_expense_id)
    references public.recurring_expenses (user_id, id) on delete cascade
);

create index recurring_expense_price_history_expense_idx
  on public.recurring_expense_price_history (recurring_expense_id, changed_at desc);

insert into public.recurring_expense_price_history
  (user_id, recurring_expense_id, previous_amount, new_amount)
select user_id, id, null, expected_amount
from public.recurring_expenses
where not exists (
  select 1 from public.recurring_expense_price_history h
  where h.recurring_expense_id = recurring_expenses.id
);

-- ---------------------------------------------------------------------
-- 8. Triggers de actualización y de historial de precios
-- ---------------------------------------------------------------------
create trigger set_updated_at before update on public.income_schedules
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.pay_period_plans
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.budget_allocations
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.credit_cards
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.card_purchases
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.card_installment_actuals
  for each row execute function public.set_updated_at();

create or replace function public.log_recurring_expense_price()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.recurring_expense_price_history
      (user_id, recurring_expense_id, previous_amount, new_amount)
    values (new.user_id, new.id, null, new.expected_amount);
    return new;
  end if;

  if new.expected_amount is distinct from old.expected_amount then
    insert into public.recurring_expense_price_history
      (user_id, recurring_expense_id, previous_amount, new_amount)
    values (new.user_id, new.id, old.expected_amount, new.expected_amount);
  end if;
  return new;
end;
$$;

create trigger recurring_expense_price_history
  after insert or update of expected_amount on public.recurring_expenses
  for each row execute function public.log_recurring_expense_price();

-- ---------------------------------------------------------------------
-- 9. Categoría de sistema para pagos de tarjeta (usuarios existentes)
-- ---------------------------------------------------------------------
update public.categories c
   set system_key = 'card_payment'
 where c.kind = 'expense'
   and c.name = 'Pago tarjeta'
   and c.system_key is null
   and not exists (
     select 1 from public.categories s
     where s.user_id = c.user_id and s.system_key = 'card_payment'
   );

insert into public.categories (user_id, name, kind, bucket, color, is_default, system_key)
select p.id, 'Pago tarjeta', 'expense', 'needs', '#f43f5e', true, 'card_payment'
from public.profiles p
where not exists (
  select 1 from public.categories c
  where c.user_id = p.id and c.system_key = 'card_payment'
)
and not exists (
  select 1 from public.categories c
  where c.user_id = p.id and c.kind = 'expense' and c.name = 'Pago tarjeta'
)
on conflict do nothing;

-- Nuevos usuarios: incluir la categoría de pago de tarjeta.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id) values (new.id)
  on conflict (id) do nothing;

  insert into public.budget_settings (user_id) values (new.id)
  on conflict (user_id) do nothing;

  insert into public.categories (user_id, name, kind, bucket, color, is_default, system_key)
  values
    (new.id, 'Salario', 'income', null, '#34d399', true, null),
    (new.id, 'Freelance', 'income', null, '#22d3ee', true, null),
    (new.id, 'Otros ingresos', 'income', null, '#60a5fa', true, null),
    (new.id, 'Alimentación', 'expense', 'needs', '#f97316', true, null),
    (new.id, 'Transporte', 'expense', 'needs', '#60a5fa', true, null),
    (new.id, 'Domicilios', 'expense', 'needs', '#fbbf24', true, null),
    (new.id, 'Entretenimiento', 'expense', 'wants', '#f472b6', true, null),
    (new.id, 'Compras', 'expense', 'wants', '#a78bfa', true, null),
    (new.id, 'Salud', 'expense', 'needs', '#fb7185', true, null),
    (new.id, 'Educación', 'expense', 'needs', '#22d3ee', true, null),
    (new.id, 'Servicios', 'expense', 'needs', '#38bdf8', true, null),
    (new.id, 'Regalos', 'expense', 'wants', '#f472b6', true, null),
    (new.id, 'Suscripciones', 'expense', 'wants', '#a78bfa', true, null),
    (new.id, 'Otros', 'expense', 'wants', '#94a3b8', true, null),
    (new.id, 'Pago de deudas', 'expense', 'needs', '#ef4444', true, 'debt_payment'),
    (new.id, 'Pago tarjeta', 'expense', 'needs', '#f43f5e', true, 'card_payment')
  on conflict do nothing;

  insert into public.accounts (user_id, name, type, initial_balance, initial_balance_date)
  values (new.id, 'Efectivo', 'cash', 0, (now() at time zone 'America/Bogota')::date)
  on conflict do nothing;

  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 10. Generación de recurrentes con asignación quincenal
-- ---------------------------------------------------------------------
create or replace function public.generate_recurring_expenses(
  p_year integer,
  p_month integer
)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_inserted integer := 0;
begin
  if p_year < 2000 or p_year > 2100 or p_month < 1 or p_month > 12 then
    raise exception 'Período inválido.' using errcode = '22023';
  end if;

  insert into public.transactions
    (user_id, type, status, name, amount, date, account_id, category_id, expense_kind,
     description, recurring_expense_id, recurrence_key, due_date, expected_amount,
     pay_period, period_month)
  select
    auth.uid(), 'expense', 'pending', r.name, r.expected_amount, d.due_date,
    r.account_id, r.category_id, 'fixed', r.description, r.id,
    to_char(d.due_date, 'YYYY-MM-DD'), d.due_date, r.expected_amount, r.pay_period,
    case
      when r.pay_period = 'end' and extract(day from d.due_date)::integer <= 14
        then (date_trunc('month', d.due_date) - interval '1 month')::date
      else date_trunc('month', d.due_date)::date
    end
  from public.recurring_expenses r
  cross join lateral public.recurring_due_dates(
    r.frequency, r.start_date, r.due_day, r.end_date, p_year, p_month
  ) as d (due_date)
  where r.user_id = auth.uid() and r.is_active
  on conflict (user_id, recurring_expense_id, recurrence_key)
    where recurring_expense_id is not null
    do nothing;

  get diagnostics v_inserted = row_count;
  return v_inserted;
end;
$$;

-- ---------------------------------------------------------------------
-- 11. Protección de movimientos vinculados (incluye tarjeta)
-- ---------------------------------------------------------------------
create or replace function public.protect_linked_transactions()
returns trigger
language plpgsql
as $$
begin
  if exists (select 1 from public.debt_payments where transaction_id = old.id)
     or exists (select 1 from public.savings_contributions where transaction_id = old.id)
     or exists (select 1 from public.card_payments where transaction_id = old.id) then
    raise exception 'El movimiento está vinculado a un pago o aporte. Gestiónalo desde su módulo.'
      using errcode = '22023';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 12. RPC: pago de tarjeta (gasto real + reducción de capital)
-- ---------------------------------------------------------------------
create or replace function public.register_card_payment(
  p_card_id uuid,
  p_amount numeric,
  p_interest numeric default 0,
  p_date date default null,
  p_account_id uuid default null,
  p_note text default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_card public.credit_cards;
  v_amount numeric(14, 2) := round(p_amount, 2);
  v_interest numeric(14, 2) := round(coalesce(p_interest, 0), 2);
  v_principal numeric(14, 2);
  v_outstanding numeric(14, 2);
  v_category uuid;
  v_transaction uuid;
  v_payment uuid;
  v_date date := coalesce(p_date, (now() at time zone 'America/Bogota')::date);
  v_period public.pay_period;
  v_period_month date;
begin
  if v_amount is null or v_amount < 0.01 then
    raise exception 'El valor del pago debe ser mayor que cero.' using errcode = '22023';
  end if;
  if v_interest < 0 or v_interest > v_amount then
    raise exception 'El interés incluido no puede superar el valor pagado.' using errcode = '22023';
  end if;
  if p_account_id is null then
    raise exception 'Debes indicar la cuenta desde la que pagas.' using errcode = '22023';
  end if;

  v_principal := v_amount - v_interest;

  select * into v_card from public.credit_cards
   where id = p_card_id and user_id = auth.uid() and is_active
   for update;
  if not found then
    raise exception 'Tarjeta no encontrada o inactiva.' using errcode = 'P0002';
  end if;

  if not exists (
    select 1 from public.accounts
    where id = p_account_id and user_id = auth.uid() and is_active
  ) then
    raise exception 'Cuenta de pago no válida o inactiva.' using errcode = '22023';
  end if;

  select coalesce(sum(capital), 0) into v_outstanding
  from public.card_purchases
  where card_id = p_card_id and user_id = auth.uid() and not is_cancelled;

  select v_outstanding - coalesce(sum(principal_amount), 0) into v_outstanding
  from public.card_payments
  where card_id = p_card_id and user_id = auth.uid();

  if v_outstanding <= 0 then
    raise exception 'La tarjeta no tiene capital pendiente.' using errcode = '22023';
  end if;
  if v_principal > v_outstanding + 0.005 then
    raise exception 'El abono a capital (%) supera el capital pendiente (%).', v_principal, v_outstanding
      using errcode = '22023';
  end if;

  select id into v_category
  from public.categories
  where user_id = auth.uid() and system_key = 'card_payment'
  limit 1;
  if v_category is null then
    select id into v_category
    from public.categories
    where user_id = auth.uid() and kind = 'expense' and is_active
    order by is_default desc, name
    limit 1;
  end if;
  if v_category is null then
    raise exception 'No existe una categoría de gasto para el pago.' using errcode = 'P0002';
  end if;

  v_period := case
    when extract(day from v_date)::integer >= 15 then 'mid'::public.pay_period
    else 'end'::public.pay_period
  end;
  v_period_month := case
    when extract(day from v_date)::integer >= 15 then date_trunc('month', v_date)::date
    else (date_trunc('month', v_date) - interval '1 month')::date
  end;

  insert into public.transactions
    (user_id, type, status, name, amount, date, account_id, category_id, expense_kind,
     description, paid_date, pay_period, period_month)
  values
    (auth.uid(), 'expense', 'settled', 'Pago tarjeta: ' || v_card.name, v_amount,
     v_date, p_account_id, v_category, 'debt', nullif(btrim(p_note), ''), v_date,
     v_period, v_period_month)
  returning id into v_transaction;

  insert into public.card_payments
    (user_id, card_id, amount, principal_amount, interest_amount, date, account_id,
     transaction_id, note)
  values
    (auth.uid(), p_card_id, v_amount, v_principal, v_interest, v_date, p_account_id,
     v_transaction, nullif(btrim(p_note), ''))
  returning id into v_payment;

  return v_payment;
end;
$$;

create or replace function public.delete_card_payment(p_payment_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_transaction uuid;
begin
  delete from public.card_payments
   where id = p_payment_id and user_id = auth.uid()
  returning transaction_id into v_transaction;

  if not found then
    raise exception 'Pago de tarjeta no encontrado.' using errcode = 'P0002';
  end if;

  delete from public.transactions where id = v_transaction and user_id = auth.uid();
end;
$$;

-- ---------------------------------------------------------------------
-- 13. Datos iniciales proporcionados (idempotente, por identidad actual)
-- ---------------------------------------------------------------------
create or replace function public.seed_phase2_data()
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_seeded timestamptz;
  v_today date := (now() at time zone 'America/Bogota')::date;
  v_month date := date_trunc('month', (now() at time zone 'America/Bogota'))::date;
  v_next_month date := (date_trunc('month', (now() at time zone 'America/Bogota')) + interval '1 month')::date;
  v_account uuid;
  v_income_category uuid;
  v_subscriptions uuid;
  v_services uuid;
  v_card_category uuid;
  v_card uuid;
  v_rate uuid;
begin
  if v_user is null then
    raise exception 'No hay identidad autenticada.' using errcode = '42501';
  end if;

  select phase2_seeded_at into v_seeded from public.profiles where id = v_user;
  if v_seeded is not null then
    return 0;
  end if;

  select id into v_account
  from public.accounts
  where user_id = v_user and is_active
  order by created_at asc
  limit 1;
  if v_account is null then
    raise exception 'Crea una cuenta activa antes de cargar los datos iniciales.';
  end if;

  select id into v_income_category
  from public.categories
  where user_id = v_user and kind = 'income'
  order by (name = 'Salario') desc, name asc
  limit 1;
  if v_income_category is null then
    raise exception 'No hay una categoría de ingreso disponible.';
  end if;

  select id into v_subscriptions
  from public.categories
  where user_id = v_user and kind = 'expense' and name = 'Suscripciones'
  limit 1;
  select id into v_services
  from public.categories
  where user_id = v_user and kind = 'expense' and name = 'Servicios'
  limit 1;
  if v_subscriptions is null then
    select id into v_subscriptions
    from public.categories
    where user_id = v_user and kind = 'expense' and is_active
    order by is_default desc, name
    limit 1;
  end if;
  if v_services is null then
    v_services := v_subscriptions;
  end if;
  if v_subscriptions is null then
    raise exception 'No hay una categoría de gasto disponible.';
  end if;

  select id into v_card_category
  from public.categories
  where user_id = v_user and system_key = 'card_payment'
  limit 1;
  if v_card_category is null then
    insert into public.categories
      (user_id, name, kind, bucket, color, is_default, system_key)
    values
      (v_user, 'Pago tarjeta', 'expense', 'needs', '#f43f5e', true, 'card_payment')
    on conflict do nothing
    returning id into v_card_category;
  end if;

  -- Ingresos planificados (no se contabilizan como recibidos).
  insert into public.income_schedules
    (user_id, name, amount, day_rule, category_id, account_id, is_active, start_date)
  values
    (v_user, 'Salario quincena 15', 500000, 'day_15', v_income_category, v_account, true,
     (v_month - interval '1 month')::date),
    (v_user, 'Salario fin de mes', 500000, 'last_day', v_income_category, v_account, true,
     (v_month - interval '1 month')::date)
  on conflict (user_id, name) do nothing;

  -- Suscripciones y servicios. La quincena es una propuesta editable.
  insert into public.recurring_expenses
    (user_id, name, expected_amount, category_id, account_id, frequency, due_day,
     start_date, is_active, description, pay_period)
  select
    v_user, x.name, x.amount, x.category_id, v_account, 'monthly', x.due_day,
    v_month, true, x.description, x.period
  from (values
    ('ChatGPT', 21000::numeric, 28::smallint, v_subscriptions, 'Suscripción mensual'::text, 'mid'::public.pay_period),
    ('Movistar', 50000::numeric, 10::smallint, v_services, 'Servicio de telefonía'::text, 'end'::public.pay_period),
    ('OpenCode', 36000::numeric, 5::smallint, v_subscriptions, 'Suscripción mensual'::text, 'end'::public.pay_period),
    ('Spotify', 13000::numeric, 27::smallint, v_subscriptions, 'Suscripción mensual'::text, 'mid'::public.pay_period),
    ('Google One', 20000::numeric, 10::smallint, v_subscriptions, 'Almacenamiento en la nube'::text, 'end'::public.pay_period)
  ) as x (name, amount, due_day, category_id, description, period)
  where not exists (
    select 1 from public.recurring_expenses r
    where r.user_id = v_user and r.name = x.name
  );

  -- Deudas personales, sin intereses ni cuotas inventadas.
  insert into public.debts
    (user_id, name, creditor, initial_amount, date, priority, description)
  select
    v_user, x.name, x.name, x.amount, v_today, 'normal'::public.debt_priority, 'Deuda personal'::text
  from (values
    ('Persona J', 200000::numeric),
    ('Mamá', 50000::numeric),
    ('Andrés', 20000::numeric)
  ) as x (name, amount)
  where not exists (
    select 1 from public.debts d
    where d.user_id = v_user and d.name = x.name
  );

  -- Tarjeta BBVA. Fechas de pago y primer extracto quedan pendientes.
  insert into public.credit_cards
    (user_id, name, issuer, brand, statement_day, payment_due_day,
     statement_confirmed, payment_due_confirmed)
  values
    (v_user, 'BBVA Mastercard Gold', 'BBVA', 'Mastercard', 30, null, false, false)
  on conflict (user_id, name) do nothing;

  select id into v_card
  from public.credit_cards
  where user_id = v_user and name = 'BBVA Mastercard Gold';

  insert into public.card_interest_rates
    (user_id, card_id, monthly_rate, annual_effective_rate, effective_from, source, is_confirmed)
  values
    (v_user, v_card, 2.1000, 28.3100, '2026-11-01',
     'Tarifario BBVA noviembre 2026 (referencia; confirmar tasa de diciembre 2026)', false)
  on conflict (card_id, effective_from) do nothing;

  select id into v_rate
  from public.card_interest_rates
  where card_id = v_card and effective_from = '2026-11-01';

  insert into public.card_purchases
    (user_id, card_id, name, capital, installments, purchase_date, first_statement_date,
     bank_installment_amount, interest_rate_id, notes)
  select
    v_user, v_card, x.name, x.capital, x.installments, x.purchase_date, null,
    x.bank_installment, v_rate, x.notes
  from (values
    ('Boletas', 776500::numeric, 6::smallint, null::date, 129417::numeric,
     'Fecha de compra y primer extracto pendientes de confirmar.'::text),
    ('Restaurante La Capilla', 253000::numeric, 5::smallint, null::date, 50600::numeric,
     'Fecha de compra y primer extracto pendientes de confirmar.'::text),
    ('Gasolina', 47800::numeric, 4::smallint, '2026-12-11'::date, 12000::numeric,
     'Capital exacto provisional; valor redondeado informado: 48.000. Primer extracto pendiente.'::text)
  ) as x (name, capital, installments, purchase_date, bank_installment, notes)
  where not exists (
    select 1 from public.card_purchases p
    where p.user_id = v_user and p.card_id = v_card and p.name = x.name
  );

  update public.profiles
     set phase2_seeded_at = now()
   where id = v_user;

  -- Obligaciones pendientes del mes actual y del siguiente (idempotente).
  perform public.generate_recurring_expenses(
    extract(year from v_month)::integer,
    extract(month from v_month)::integer
  );
  perform public.generate_recurring_expenses(
    extract(year from v_next_month)::integer,
    extract(month from v_next_month)::integer
  );

  return 1;
end;
$$;

-- ---------------------------------------------------------------------
-- 14. RLS de las tablas nuevas
-- ---------------------------------------------------------------------
do $$
declare
  target record;
begin
  for target in
    select * from (values
      ('income_schedules', 'user_id'),
      ('pay_period_plans', 'user_id'),
      ('budget_allocations', 'user_id'),
      ('credit_cards', 'user_id'),
      ('card_interest_rates', 'user_id'),
      ('card_purchases', 'user_id'),
      ('card_installment_actuals', 'user_id'),
      ('card_payments', 'user_id'),
      ('recurring_expense_price_history', 'user_id')
    ) as t (table_name, owner_column)
  loop
    execute format('alter table public.%I enable row level security', target.table_name);

    execute format(
      'create policy %I on public.%I for select to authenticated using (%I = (select auth.uid()))',
      target.table_name || '_select_own', target.table_name, target.owner_column
    );
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (%I = (select auth.uid()))',
      target.table_name || '_insert_own', target.table_name, target.owner_column
    );
    execute format(
      'create policy %I on public.%I for update to authenticated using (%I = (select auth.uid())) with check (%I = (select auth.uid()))',
      target.table_name || '_update_own', target.table_name, target.owner_column, target.owner_column
    );
    execute format(
      'create policy %I on public.%I for delete to authenticated using (%I = (select auth.uid()))',
      target.table_name || '_delete_own', target.table_name, target.owner_column
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- 15. Permisos
-- ---------------------------------------------------------------------
revoke all on public.income_schedules, public.pay_period_plans,
  public.budget_allocations, public.credit_cards, public.card_interest_rates,
  public.card_purchases, public.card_installment_actuals, public.card_payments,
  public.recurring_expense_price_history
from anon;

grant select, insert, update, delete on public.income_schedules,
  public.pay_period_plans, public.budget_allocations, public.credit_cards,
  public.card_interest_rates, public.card_purchases,
  public.card_installment_actuals, public.card_payments,
  public.recurring_expense_price_history
to authenticated;

revoke all on function public.register_card_payment(uuid, numeric, numeric, date, uuid, text)
  from public, anon;
revoke all on function public.delete_card_payment(uuid) from public, anon;
revoke all on function public.seed_phase2_data() from public, anon;
revoke all on function public.log_recurring_expense_price() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.protect_linked_transactions() from public, anon, authenticated;

grant execute on function public.register_card_payment(uuid, numeric, numeric, date, uuid, text)
  to authenticated;
grant execute on function public.delete_card_payment(uuid) to authenticated;
grant execute on function public.seed_phase2_data() to authenticated;
