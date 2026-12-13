-- =====================================================================
-- Finanzas Personales — esquema inicial
-- Ejecutar en el SQL Editor de Supabase (rol postgres) o con la CLI.
-- Protección: RLS estricta por user_id = auth.uid() (identidad anónima).
-- Dinero: numeric(14,2). Fechas de negocio: date (sin zona horaria).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. Tipos
-- ---------------------------------------------------------------------
create type public.account_type as enum ('cash', 'nequi', 'daviplata', 'bank', 'savings', 'other');
create type public.category_kind as enum ('income', 'expense');
create type public.budget_bucket as enum ('needs', 'wants', 'savings');
create type public.transaction_type as enum ('income', 'expense', 'transfer');
create type public.transaction_status as enum ('pending', 'settled');
create type public.expense_kind as enum ('fixed', 'variable', 'debt');
create type public.recurrence_frequency as enum ('weekly', 'biweekly', 'monthly', 'yearly');
create type public.goal_status as enum ('active', 'completed', 'cancelled');

-- ---------------------------------------------------------------------
-- 2. Utilidades
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 3. Perfil y preferencias
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  currency text not null default 'COP',
  timezone text not null default 'America/Bogota',
  created_at timestamptz not null default now()
);

create table public.budget_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  needs_pct numeric(5, 2) not null default 50 check (needs_pct between 0 and 100),
  wants_pct numeric(5, 2) not null default 30 check (wants_pct between 0 and 100),
  savings_pct numeric(5, 2) not null default 20 check (savings_pct between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint budget_settings_pct_sum check (needs_pct + wants_pct + savings_pct = 100)
);

-- ---------------------------------------------------------------------
-- 4. Cuentas
-- ---------------------------------------------------------------------
create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  type public.account_type not null default 'other',
  initial_balance numeric(14, 2) not null default 0,
  initial_balance_date date not null default (now() at time zone 'America/Bogota')::date,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint accounts_user_id_id_key unique (user_id, id),
  constraint accounts_user_name_key unique (user_id, name)
);

create index accounts_user_idx on public.accounts (user_id, is_active);

-- ---------------------------------------------------------------------
-- 5. Categorías (soft delete para conservar historia)
-- ---------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 60),
  kind public.category_kind not null,
  bucket public.budget_bucket,
  color text not null default '#64748b' check (color ~ '^#[0-9a-fA-F]{6}$'),
  is_default boolean not null default false,
  is_active boolean not null default true,
  system_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint categories_user_id_id_key unique (user_id, id),
  constraint categories_user_kind_name_key unique (user_id, kind, name),
  constraint categories_user_system_key_key unique (user_id, system_key),
  constraint categories_bucket_kind check (
    (kind = 'income' and bucket is null) or (kind = 'expense' and bucket is not null)
  )
);

create index categories_user_idx on public.categories (user_id, kind, is_active);

-- ---------------------------------------------------------------------
-- 6. Plantillas de gastos recurrentes
-- ---------------------------------------------------------------------
create table public.recurring_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 100),
  expected_amount numeric(14, 2) not null check (expected_amount > 0),
  category_id uuid not null,
  account_id uuid not null,
  frequency public.recurrence_frequency not null default 'monthly',
  due_day smallint not null default 1 check (due_day between 1 and 31),
  start_date date not null default (now() at time zone 'America/Bogota')::date,
  end_date date,
  is_active boolean not null default true,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint recurring_expenses_user_id_id_key unique (user_id, id),
  constraint recurring_expenses_dates_check check (end_date is null or end_date >= start_date),
  constraint recurring_expenses_account_fk foreign key (user_id, account_id)
    references public.accounts (user_id, id) on delete restrict,
  constraint recurring_expenses_category_fk foreign key (user_id, category_id)
    references public.categories (user_id, id) on delete restrict
);

create index recurring_expenses_user_idx on public.recurring_expenses (user_id, is_active);

-- ---------------------------------------------------------------------
-- 7. Movimientos (ingresos, gastos y transferencias)
-- ---------------------------------------------------------------------
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type public.transaction_type not null,
  status public.transaction_status not null default 'settled',
  name text not null check (length(btrim(name)) between 1 and 120),
  amount numeric(14, 2) not null check (amount > 0),
  date date not null default (now() at time zone 'America/Bogota')::date,
  account_id uuid not null,
  transfer_account_id uuid,
  category_id uuid,
  expense_kind public.expense_kind,
  description text,
  recurring_expense_id uuid references public.recurring_expenses (id) on delete set null,
  recurrence_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint transactions_transfer_shape check (
    (
      type = 'transfer'
      and transfer_account_id is not null
      and transfer_account_id <> account_id
      and category_id is null
      and expense_kind is null
      and status = 'settled'
    )
    or (
      type <> 'transfer'
      and transfer_account_id is null
      and category_id is not null
      and (type = 'expense') = (expense_kind is not null)
    )
  ),
  constraint transactions_account_fk foreign key (user_id, account_id)
    references public.accounts (user_id, id) on delete restrict,
  constraint transactions_transfer_account_fk foreign key (user_id, transfer_account_id)
    references public.accounts (user_id, id) on delete restrict,
  constraint transactions_category_fk foreign key (user_id, category_id)
    references public.categories (user_id, id) on delete restrict
);

create index transactions_user_date_idx on public.transactions (user_id, date desc);
create index transactions_user_type_date_idx on public.transactions (user_id, type, date desc);
create index transactions_user_category_idx on public.transactions (user_id, category_id);
create index transactions_user_account_idx on public.transactions (user_id, account_id);
create index transactions_user_status_idx on public.transactions (user_id, status);
create index transactions_user_expense_kind_idx on public.transactions (user_id, expense_kind);

-- Idempotencia de recurrencias: una ocurrencia por plantilla y fecha.
create unique index transactions_recurrence_uidx
  on public.transactions (user_id, recurring_expense_id, recurrence_key)
  where recurring_expense_id is not null;

-- ---------------------------------------------------------------------
-- 8. Presupuestos
-- ---------------------------------------------------------------------
create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  year integer not null check (year between 2000 and 2100),
  month smallint not null check (month between 1 and 12),
  category_id uuid not null,
  amount numeric(14, 2) not null check (amount >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint budgets_user_period_category_key unique (user_id, year, month, category_id),
  constraint budgets_category_fk foreign key (user_id, category_id)
    references public.categories (user_id, id) on delete restrict
);

create index budgets_user_period_idx on public.budgets (user_id, year, month);

-- ---------------------------------------------------------------------
-- 9. Ahorros y metas
-- ---------------------------------------------------------------------
create table public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 100),
  description text,
  target_amount numeric(14, 2) not null check (target_amount > 0),
  target_date date,
  status public.goal_status not null default 'active',
  account_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint savings_goals_user_id_id_key unique (user_id, id),
  constraint savings_goals_account_fk foreign key (user_id, account_id)
    references public.accounts (user_id, id) on delete restrict
);

create index savings_goals_user_idx on public.savings_goals (user_id, status);

create table public.savings_contributions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id uuid not null,
  amount numeric(14, 2) not null check (amount > 0),
  date date not null default (now() at time zone 'America/Bogota')::date,
  is_transfer boolean not null default false,
  account_id uuid,
  transaction_id uuid unique references public.transactions (id) on delete restrict,
  note text,
  created_at timestamptz not null default now(),
  constraint savings_contributions_goal_fk foreign key (user_id, goal_id)
    references public.savings_goals (user_id, id) on delete restrict,
  constraint savings_contributions_account_fk foreign key (user_id, account_id)
    references public.accounts (user_id, id) on delete restrict,
  constraint savings_contributions_shape check (
    (is_transfer and account_id is not null and transaction_id is not null)
    or (not is_transfer and account_id is null and transaction_id is null)
  )
);

create index savings_contributions_user_date_idx on public.savings_contributions (user_id, date desc);
create index savings_contributions_goal_idx on public.savings_contributions (goal_id);

-- ---------------------------------------------------------------------
-- 10. Deudas y pagos
-- ---------------------------------------------------------------------
create table public.debts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 100),
  creditor text,
  initial_amount numeric(14, 2) not null check (initial_amount > 0),
  date date not null default (now() at time zone 'America/Bogota')::date,
  due_date date,
  installment_count integer check (installment_count is null or installment_count > 0),
  installment_amount numeric(14, 2) check (installment_amount is null or installment_amount > 0),
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint debts_user_id_id_key unique (user_id, id)
);

create index debts_user_idx on public.debts (user_id);

create table public.debt_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  debt_id uuid not null,
  amount numeric(14, 2) not null check (amount > 0),
  date date not null default (now() at time zone 'America/Bogota')::date,
  account_id uuid not null,
  transaction_id uuid not null unique references public.transactions (id) on delete restrict,
  note text,
  created_at timestamptz not null default now(),
  constraint debt_payments_debt_fk foreign key (user_id, debt_id)
    references public.debts (user_id, id) on delete restrict,
  constraint debt_payments_account_fk foreign key (user_id, account_id)
    references public.accounts (user_id, id) on delete restrict
);

create index debt_payments_user_date_idx on public.debt_payments (user_id, date desc);
create index debt_payments_debt_idx on public.debt_payments (debt_id);

-- ---------------------------------------------------------------------
-- 11. Triggers de integridad y updated_at
-- ---------------------------------------------------------------------
-- La categoría debe existir y corresponder al tipo de movimiento.
create or replace function public.validate_transaction_category()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_kind public.category_kind;
begin
  if new.type = 'transfer' then
    return new;
  end if;

  select kind into v_kind
    from public.categories
   where id = new.category_id and user_id = new.user_id;

  if v_kind is null then
    raise exception 'La categoría del movimiento no existe.' using errcode = '23503';
  end if;

  if (new.type = 'income' and v_kind <> 'income')
     or (new.type = 'expense' and v_kind <> 'expense') then
    raise exception 'La categoría no corresponde al tipo de movimiento.' using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger validate_transaction_category
  before insert or update of type, category_id on public.transactions
  for each row execute function public.validate_transaction_category();

-- Presupuestos y plantillas recurrentes solo usan categorías de gasto.
create or replace function public.validate_expense_category()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_kind public.category_kind;
begin
  select kind into v_kind
    from public.categories
   where id = new.category_id and user_id = new.user_id;

  if v_kind is null then
    raise exception 'La categoría no existe.' using errcode = '23503';
  end if;
  if v_kind <> 'expense' then
    raise exception 'Debes usar una categoría de gasto.' using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger validate_budget_category
  before insert or update of category_id on public.budgets
  for each row execute function public.validate_expense_category();

create trigger validate_recurring_category
  before insert or update of category_id on public.recurring_expenses
  for each row execute function public.validate_expense_category();

create trigger set_updated_at before update on public.accounts
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.categories
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.recurring_expenses
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.transactions
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.budgets
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.savings_goals
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.debts
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.budget_settings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 12. Semilla al crear la identidad (anónima)
-- ---------------------------------------------------------------------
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
    (new.id, 'Pago de deudas', 'expense', 'needs', '#ef4444', true, 'debt_payment')
  on conflict do nothing;

  insert into public.accounts (user_id, name, type, initial_balance, initial_balance_date)
  values (new.id, 'Efectivo', 'cash', 0, (now() at time zone 'America/Bogota')::date)
  on conflict do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- 13. RPC: transferencias (una sola fila atómica)
-- ---------------------------------------------------------------------
create or replace function public.create_transfer(
  p_from_account uuid,
  p_to_account uuid,
  p_amount numeric,
  p_date date default current_date,
  p_name text default null,
  p_description text default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id uuid;
  v_from public.accounts;
  v_to public.accounts;
  v_amount numeric(14, 2) := round(p_amount, 2);
begin
  if v_amount is null or v_amount < 0.01 then
    raise exception 'El valor de la transferencia debe ser mayor que cero.' using errcode = '22023';
  end if;
  if p_from_account = p_to_account then
    raise exception 'La cuenta de origen y destino deben ser diferentes.' using errcode = '22023';
  end if;

  select * into v_from from public.accounts
   where id = p_from_account and user_id = auth.uid();
  if not found then
    raise exception 'Cuenta de origen no encontrada.' using errcode = 'P0002';
  end if;
  if not v_from.is_active then
    raise exception 'La cuenta de origen está inactiva.' using errcode = '22023';
  end if;

  select * into v_to from public.accounts
   where id = p_to_account and user_id = auth.uid();
  if not found then
    raise exception 'Cuenta de destino no encontrada.' using errcode = 'P0002';
  end if;
  if not v_to.is_active then
    raise exception 'La cuenta de destino está inactiva.' using errcode = '22023';
  end if;

  insert into public.transactions
    (user_id, type, status, name, amount, date, account_id, transfer_account_id, description)
  values
    (auth.uid(), 'transfer', 'settled',
     coalesce(nullif(btrim(p_name), ''), 'Transferencia'),
     v_amount, coalesce(p_date, (now() at time zone 'America/Bogota')::date), p_from_account, p_to_account,
     nullif(btrim(p_description), ''))
  returning id into v_id;

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------
-- 14. RPC: pagos de deuda (gasto + pago, atómico)
-- ---------------------------------------------------------------------
create or replace function public.register_debt_payment(
  p_debt_id uuid,
  p_amount numeric,
  p_date date default current_date,
  p_account_id uuid default null,
  p_note text default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_debt public.debts;
  v_paid numeric(14, 2);
  v_outstanding numeric(14, 2);
  v_amount numeric(14, 2) := round(p_amount, 2);
  v_category uuid;
  v_transaction uuid;
  v_payment uuid;
begin
  if v_amount is null or v_amount < 0.01 then
    raise exception 'El valor del pago debe ser mayor que cero.' using errcode = '22023';
  end if;
  if p_account_id is null then
    raise exception 'Debes indicar la cuenta desde la que pagas.' using errcode = '22023';
  end if;

  select * into v_debt from public.debts
   where id = p_debt_id and user_id = auth.uid()
   for update;
  if not found then
    raise exception 'Deuda no encontrada.' using errcode = 'P0002';
  end if;

  select coalesce(sum(amount), 0) into v_paid
    from public.debt_payments
   where debt_id = p_debt_id and user_id = auth.uid();

  v_outstanding := v_debt.initial_amount - v_paid;
  if v_outstanding <= 0 then
    raise exception 'La deuda ya está pagada en su totalidad.' using errcode = '22023';
  end if;
  if v_amount > v_outstanding + 0.005 then
    raise exception 'El pago (%) supera el saldo pendiente (%).', v_amount, v_outstanding
      using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.accounts
     where id = p_account_id and user_id = auth.uid() and is_active
  ) then
    raise exception 'Cuenta de pago no válida o inactiva.' using errcode = '22023';
  end if;

  select id into v_category
    from public.categories
   where user_id = auth.uid() and system_key = 'debt_payment'
   limit 1;
  if v_category is null then
    select id into v_category
      from public.categories
     where user_id = auth.uid() and kind = 'expense' and is_active
     order by is_default desc, name
     limit 1;
  end if;
  if v_category is null then
    raise exception 'No existe una categoría de gasto para registrar el pago.' using errcode = 'P0002';
  end if;

  insert into public.transactions
    (user_id, type, status, name, amount, date, account_id, category_id, expense_kind, description)
  values
    (auth.uid(), 'expense', 'settled', 'Pago: ' || v_debt.name, v_amount,
     coalesce(p_date, (now() at time zone 'America/Bogota')::date), p_account_id, v_category, 'debt',
     nullif(btrim(p_note), ''))
  returning id into v_transaction;

  insert into public.debt_payments
    (user_id, debt_id, amount, date, account_id, transaction_id, note)
  values
    (auth.uid(), p_debt_id, v_amount, coalesce(p_date, (now() at time zone 'America/Bogota')::date), p_account_id,
     v_transaction, nullif(btrim(p_note), ''))
  returning id into v_payment;

  return v_payment;
end;
$$;

create or replace function public.delete_debt_payment(p_payment_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_transaction uuid;
begin
  delete from public.debt_payments
   where id = p_payment_id and user_id = auth.uid()
  returning transaction_id into v_transaction;

  if not found then
    raise exception 'Pago no encontrado.' using errcode = 'P0002';
  end if;

  delete from public.transactions where id = v_transaction and user_id = auth.uid();
end;
$$;

-- ---------------------------------------------------------------------
-- 15. RPC: aportes de ahorro (reservado o transferido, atómico)
-- ---------------------------------------------------------------------
create or replace function public.register_savings_contribution(
  p_goal_id uuid,
  p_amount numeric,
  p_date date default current_date,
  p_account_id uuid default null,
  p_note text default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_goal public.savings_goals;
  v_amount numeric(14, 2) := round(p_amount, 2);
  v_transaction uuid;
  v_contribution uuid;
begin
  if v_amount is null or v_amount < 0.01 then
    raise exception 'El aporte debe ser mayor que cero.' using errcode = '22023';
  end if;

  select * into v_goal from public.savings_goals
   where id = p_goal_id and user_id = auth.uid();
  if not found then
    raise exception 'Meta de ahorro no encontrada.' using errcode = 'P0002';
  end if;
  if v_goal.status <> 'active' then
    raise exception 'La meta no está activa.' using errcode = '22023';
  end if;

  if p_account_id is not null then
    if v_goal.account_id is null then
      raise exception 'La meta no tiene una cuenta de ahorro asociada.' using errcode = '22023';
    end if;
    if p_account_id = v_goal.account_id then
      raise exception 'La cuenta de origen debe ser distinta a la cuenta de ahorro.' using errcode = '22023';
    end if;
    if not exists (
      select 1 from public.accounts
       where id = v_goal.account_id and user_id = auth.uid() and is_active
    ) then
      raise exception 'La cuenta de ahorro de la meta no está activa.' using errcode = '22023';
    end if;
    if not exists (
      select 1 from public.accounts
       where id = p_account_id and user_id = auth.uid() and is_active
    ) then
      raise exception 'Cuenta de origen no válida o inactiva.' using errcode = '22023';
    end if;

    insert into public.transactions
      (user_id, type, status, name, amount, date, account_id, transfer_account_id, description)
    values
      (auth.uid(), 'transfer', 'settled', 'Aporte: ' || v_goal.name, v_amount,
       coalesce(p_date, (now() at time zone 'America/Bogota')::date), p_account_id, v_goal.account_id,
       nullif(btrim(p_note), ''))
    returning id into v_transaction;
  end if;

  insert into public.savings_contributions
    (user_id, goal_id, amount, date, is_transfer, account_id, transaction_id, note)
  values
    (auth.uid(), p_goal_id, v_amount, coalesce(p_date, (now() at time zone 'America/Bogota')::date),
     v_transaction is not null, p_account_id, v_transaction, nullif(btrim(p_note), ''))
  returning id into v_contribution;

  return v_contribution;
end;
$$;

create or replace function public.delete_savings_contribution(p_contribution_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_transaction uuid;
begin
  delete from public.savings_contributions
   where id = p_contribution_id and user_id = auth.uid()
  returning transaction_id into v_transaction;

  if not found then
    raise exception 'Aporte no encontrado.' using errcode = 'P0002';
  end if;

  if v_transaction is not null then
    delete from public.transactions where id = v_transaction and user_id = auth.uid();
  end if;end;
$$;

-- Eliminar metas con sus aportes y transferencias asociadas (atómico).
create or replace function public.delete_savings_goal(p_goal_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_transactions uuid[];
begin
  select array_agg(transaction_id) filter (where transaction_id is not null)
    into v_transactions
    from public.savings_contributions
   where goal_id = p_goal_id and user_id = auth.uid();

  delete from public.savings_contributions
   where goal_id = p_goal_id and user_id = auth.uid();

  if v_transactions is not null then
    delete from public.transactions
     where id = any (v_transactions) and user_id = auth.uid();
  end if;

  delete from public.savings_goals
   where id = p_goal_id and user_id = auth.uid();

  if not found then
    raise exception 'Meta de ahorro no encontrada.' using errcode = 'P0002';
  end if;
end;
$$;

-- Eliminar deudas con sus pagos y gastos asociados (atómico).
create or replace function public.delete_debt(p_debt_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_transactions uuid[];
begin
  select array_agg(transaction_id)
    into v_transactions
    from public.debt_payments
   where debt_id = p_debt_id and user_id = auth.uid();

  delete from public.debt_payments
   where debt_id = p_debt_id and user_id = auth.uid();

  if v_transactions is not null then
    delete from public.transactions
     where id = any (v_transactions) and user_id = auth.uid();
  end if;

  delete from public.debts
   where id = p_debt_id and user_id = auth.uid();

  if not found then
    raise exception 'Deuda no encontrada.' using errcode = 'P0002';
  end if;
end;
$$;

-- Proteger movimientos vinculados a pagos de deuda o aportes de ahorro:
-- su edición/eliminación debe hacerse desde el módulo que los originó.
create or replace function public.protect_linked_transactions()
returns trigger
language plpgsql
as $$
begin
  if exists (select 1 from public.debt_payments where transaction_id = old.id)
     or exists (select 1 from public.savings_contributions where transaction_id = old.id) then
    raise exception 'El movimiento está vinculado a un pago de deuda o a un aporte de ahorro. Gestiónalo desde su módulo.'
      using errcode = '22023';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger protect_linked_transactions
  before update or delete on public.transactions
  for each row execute function public.protect_linked_transactions();

-- ---------------------------------------------------------------------
-- 16. Recurrencias: fechas de vencimiento e idempotencia
-- ---------------------------------------------------------------------
create or replace function public.recurring_due_dates(
  p_frequency public.recurrence_frequency,
  p_start date,
  p_due_day integer,
  p_end_date date,
  p_year integer,
  p_month integer
)
returns setof date
language plpgsql
immutable
as $$
declare
  v_month_start date := make_date(p_year, p_month, 1);
  v_month_end date := (make_date(p_year, p_month, 1) + interval '1 month - 1 day')::date;
  v_last_day integer := extract(day from v_month_end)::integer;
  v_due date;
  v_step integer;
begin
  if p_frequency in ('weekly', 'biweekly') then
    v_step := case when p_frequency = 'weekly' then 7 else 14 end;
    v_due := p_start;
    while v_due <= v_month_end loop
      if v_due >= v_month_start and (p_end_date is null or v_due <= p_end_date) then
        return next v_due;
      end if;
      v_due := v_due + v_step;
    end loop;
  elsif p_frequency = 'monthly' then
    v_due := make_date(p_year, p_month, least(p_due_day, v_last_day));
    if v_due >= p_start and (p_end_date is null or v_due <= p_end_date) then
      return next v_due;
    end if;
  else
    if extract(month from p_start)::integer = p_month then
      v_due := make_date(p_year, p_month, least(p_due_day, v_last_day));
      if v_due >= p_start and (p_end_date is null or v_due <= p_end_date) then
        return next v_due;
      end if;
    end if;
  end if;
  return;
end;
$$;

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
  v_count integer := 0;
  v_inserted integer := 0;
begin
  if p_year < 2000 or p_year > 2100 or p_month < 1 or p_month > 12 then
    raise exception 'Período inválido.' using errcode = '22023';
  end if;

  insert into public.transactions
    (user_id, type, status, name, amount, date, account_id, category_id, expense_kind,
     description, recurring_expense_id, recurrence_key)
  select
    auth.uid(), 'expense', 'pending', r.name, r.expected_amount, d.due_date,
    r.account_id, r.category_id, 'fixed', r.description, r.id, to_char(d.due_date, 'YYYY-MM-DD')
  from public.recurring_expenses r
  cross join lateral public.recurring_due_dates(
    r.frequency, r.start_date, r.due_day, r.end_date, p_year, p_month
  ) as d (due_date)
  where r.user_id = auth.uid() and r.is_active
  on conflict (user_id, recurring_expense_id, recurrence_key)
    where recurring_expense_id is not null
    do nothing;

  get diagnostics v_inserted = row_count;
  v_count := v_count + v_inserted;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------
-- 17. RLS
-- ---------------------------------------------------------------------
do $$
declare
  target record;
begin
  for target in
    select * from (values
      ('profiles', 'id'),
      ('budget_settings', 'user_id'),
      ('accounts', 'user_id'),
      ('categories', 'user_id'),
      ('recurring_expenses', 'user_id'),
      ('transactions', 'user_id'),
      ('budgets', 'user_id'),
      ('savings_goals', 'user_id'),
      ('savings_contributions', 'user_id'),
      ('debts', 'user_id'),
      ('debt_payments', 'user_id')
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
-- 18. Permisos (solo authenticated; RLS decide las filas)
-- ---------------------------------------------------------------------
revoke all on all tables in schema public from anon;
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;

revoke all on function public.create_transfer(uuid, uuid, numeric, date, text, text) from public, anon;
revoke all on function public.register_debt_payment(uuid, numeric, date, uuid, text) from public, anon;
revoke all on function public.delete_debt_payment(uuid) from public, anon;
revoke all on function public.register_savings_contribution(uuid, numeric, date, uuid, text) from public, anon;
revoke all on function public.delete_savings_contribution(uuid) from public, anon;
revoke all on function public.delete_savings_goal(uuid) from public, anon;
revoke all on function public.delete_debt(uuid) from public, anon;
revoke all on function public.generate_recurring_expenses(integer, integer) from public, anon;
revoke all on function public.recurring_due_dates(public.recurrence_frequency, date, integer, date, integer, integer) from public, anon;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.protect_linked_transactions() from public, anon, authenticated;
revoke all on function public.validate_transaction_category() from public, anon, authenticated;
revoke all on function public.validate_expense_category() from public, anon, authenticated;

grant execute on function public.create_transfer(uuid, uuid, numeric, date, text, text) to authenticated;
grant execute on function public.register_debt_payment(uuid, numeric, date, uuid, text) to authenticated;
grant execute on function public.delete_debt_payment(uuid) to authenticated;
grant execute on function public.register_savings_contribution(uuid, numeric, date, uuid, text) to authenticated;
grant execute on function public.delete_savings_contribution(uuid) to authenticated;
grant execute on function public.delete_savings_goal(uuid) to authenticated;
grant execute on function public.delete_debt(uuid) to authenticated;
grant execute on function public.generate_recurring_expenses(integer, integer) to authenticated;
grant execute on function public.recurring_due_dates(public.recurrence_frequency, date, integer, date, integer, integer) to authenticated;
