-- =====================================================================
-- Fase 3: experiencia simplificada, préstamos y reservas entre quincenas
-- Migración incremental. No elimina movimientos ni tablas existentes.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Ingresos: marca de préstamo y categorías fijas
-- ---------------------------------------------------------------------
alter table public.transactions
  add column is_loan_income boolean not null default false;

do $$
declare
  p record;
  v_salary uuid;
  v_other uuid;
  v_loan uuid;
begin
  for p in select id from public.profiles loop
    -- Salario
    select id into v_salary
    from public.categories
    where user_id = p.id and kind = 'income' and system_key = 'salary'
    limit 1;
    if v_salary is null then
      select id into v_salary
      from public.categories
      where user_id = p.id and kind = 'income' and name = 'Salario'
      limit 1;
      if v_salary is not null then
        update public.categories set system_key = 'salary' where id = v_salary;
      end if;
    end if;
    if v_salary is null then
      insert into public.categories (user_id, name, kind, bucket, color, is_default, system_key)
      values (p.id, 'Salario', 'income', null, '#34d399', true, 'salary')
      returning id into v_salary;
    end if;

    -- Otros ingresos
    select id into v_other
    from public.categories
    where user_id = p.id and kind = 'income' and system_key = 'other_income'
    limit 1;
    if v_other is null then
      select id into v_other
      from public.categories
      where user_id = p.id and kind = 'income' and name = 'Otros ingresos'
      limit 1;
      if v_other is not null then
        update public.categories set system_key = 'other_income' where id = v_other;
      end if;
    end if;
    if v_other is null then
      insert into public.categories (user_id, name, kind, bucket, color, is_default, system_key)
      values (p.id, 'Otros ingresos', 'income', null, '#60a5fa', true, 'other_income')
      returning id into v_other;
    end if;

    -- Salario y Otros ingresos son obligatorias y deben quedar activas.
    update public.categories
       set is_active = true
     where id in (v_salary, v_other);

    -- Préstamo recibido (categoría interna, no visible en el formulario)
    select id into v_loan
    from public.categories
    where user_id = p.id and system_key = 'loan_income'
    limit 1;
    if v_loan is null then
      insert into public.categories (user_id, name, kind, bucket, color, is_default, system_key)
      values (p.id, 'Préstamo recibido', 'income', null, '#94a3b8', false, 'loan_income')
      returning id into v_loan;
    end if;

    -- Reasignar movimientos de ingresos que no sean Salario/Otros/Préstamo.
    update public.transactions
       set category_id = v_other
     where user_id = p.id
       and type = 'income'
       and category_id in (
         select id from public.categories
         where user_id = p.id and kind = 'income'
           and id not in (v_salary, v_other, v_loan)
       );

    -- Eliminar categorías de ingreso no permitidas (sin tocar movimientos).
    delete from public.categories
     where user_id = p.id
       and kind = 'income'
       and id not in (v_salary, v_other, v_loan);
  end loop;
end;
$$;

-- Nuevos usuarios: solo Salario, Otros ingresos y Préstamo recibido como ingresos.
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
    (new.id, 'Salario', 'income', null, '#34d399', true, 'salary'),
    (new.id, 'Otros ingresos', 'income', null, '#60a5fa', true, 'other_income'),
    (new.id, 'Préstamo recibido', 'income', null, '#94a3b8', false, 'loan_income'),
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
-- 2. Reservas para pagos futuros entre quincenas
-- ---------------------------------------------------------------------
create type public.reserve_kind as enum ('card', 'debt', 'other');

create table public.reserve_targets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 100),
  target_amount numeric(14, 2) not null check (target_amount > 0),
  due_date date,
  kind public.reserve_kind not null default 'other',
  linked_id uuid,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reserve_targets_user_id_id_key unique (user_id, id),
  constraint reserve_targets_card_link check (kind <> 'card' or linked_id is not null)
);

create unique index reserve_targets_active_card_uidx
  on public.reserve_targets (user_id, linked_id)
  where kind = 'card' and is_active and linked_id is not null;

create index reserve_targets_user_idx on public.reserve_targets (user_id, is_active);

create table public.reserve_allocations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  target_id uuid not null,
  period_month date not null,
  period public.pay_period not null,
  amount numeric(14, 2) not null check (amount > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reserve_allocations_user_id_id_key unique (user_id, id),
  constraint reserve_allocations_target_period_key unique (target_id, period_month, period),
  constraint reserve_allocations_month_first_day
    check (period_month = (date_trunc('month', period_month))::date),
  constraint reserve_allocations_target_fk foreign key (user_id, target_id)
    references public.reserve_targets (user_id, id) on delete cascade
);

create index reserve_allocations_user_period_idx
  on public.reserve_allocations (user_id, period_month, period);

create trigger set_updated_at before update on public.reserve_targets
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.reserve_allocations
  for each row execute function public.set_updated_at();

-- No reservar más de lo que vale la obligación.
create or replace function public.validate_reserve_allocation()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_target numeric(14, 2);
  v_total numeric(14, 2);
begin
  select target_amount into v_target
    from public.reserve_targets
   where id = new.target_id and user_id = new.user_id and is_active;
  if v_target is null then
    raise exception 'La reserva no existe o está inactiva.' using errcode = 'P0002';
  end if;

  select coalesce(sum(amount), 0) into v_total
    from public.reserve_allocations
   where target_id = new.target_id and id <> new.id;

  if v_total + new.amount > v_target + 0.005 then
    raise exception 'La reserva supera el valor pendiente de la obligación.' using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger validate_reserve_allocation
  before insert or update on public.reserve_allocations
  for each row execute function public.validate_reserve_allocation();

-- No reducir el objetivo por debajo de lo ya reservado.
create or replace function public.validate_reserve_target()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_total numeric(14, 2);
begin
  select coalesce(sum(amount), 0) into v_total
    from public.reserve_allocations
   where target_id = old.id;
  if new.target_amount < v_total - 0.005 then
    raise exception 'No puedes reducir la obligación por debajo de lo ya reservado (%).', v_total
      using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger validate_reserve_target
  before update of target_amount on public.reserve_targets
  for each row execute function public.validate_reserve_target();

-- ---------------------------------------------------------------------
-- 3. RPC: ingreso por préstamo con deuda asociada
-- ---------------------------------------------------------------------
create or replace function public.register_loan_income(
  p_amount numeric,
  p_date date default null,
  p_name text default null,
  p_account_id uuid default null,
  p_origin text default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_amount numeric(14, 2) := round(p_amount, 2);
  v_date date := coalesce(p_date, (now() at time zone 'America/Bogota')::date);
  v_origin text := btrim(coalesce(p_origin, ''));
  v_name text;
  v_category uuid;
  v_month_end date;
  v_period public.pay_period;
  v_period_month date;
  v_transaction uuid;
begin
  if v_amount is null or v_amount < 0.01 then
    raise exception 'El valor del préstamo debe ser mayor que cero.' using errcode = '22023';
  end if;
  if p_account_id is null then
    raise exception 'Selecciona la cuenta donde recibes el dinero.' using errcode = '22023';
  end if;
  if v_origin = '' then
    raise exception 'Indica de dónde viene el dinero.' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.accounts
    where id = p_account_id and user_id = auth.uid() and is_active
  ) then
    raise exception 'Cuenta no válida o inactiva.' using errcode = '22023';
  end if;

  select id into v_category
    from public.categories
   where user_id = auth.uid() and system_key = 'loan_income'
   limit 1;
  if v_category is null then
    raise exception 'Falta la categoría interna de préstamos. Aplica la migración de fase 3.'
      using errcode = 'P0002';
  end if;

  v_name := coalesce(nullif(btrim(coalesce(p_name, '')), ''), 'Préstamo de ' || v_origin);
  v_month_end := (date_trunc('month', v_date) + interval '1 month - 1 day')::date;
  v_period := case
    when extract(day from v_date) = extract(day from v_month_end) then 'end'::public.pay_period
    when extract(day from v_date) <= 14 then 'end'::public.pay_period
    else 'mid'::public.pay_period
  end;
  v_period_month := case
    when extract(day from v_date) <= 14
      then (date_trunc('month', v_date) - interval '1 month')::date
    else date_trunc('month', v_date)::date
  end;

  insert into public.transactions
    (user_id, type, status, name, amount, date, account_id, category_id, description,
     paid_date, pay_period, period_month, is_loan_income)
  values
    (auth.uid(), 'income', 'settled', v_name, v_amount, v_date, p_account_id, v_category,
     'Origen: ' || v_origin, v_date, v_period, v_period_month, true)
  returning id into v_transaction;

  insert into public.debts
    (user_id, name, creditor, initial_amount, date, priority, description)
  values
    (auth.uid(), v_name, v_origin, v_amount, v_date, 'normal',
     'Préstamo recibido. Debe devolverse.');

  return v_transaction;
end;
$$;

-- ---------------------------------------------------------------------
-- 4. RPC: eliminar categoría con reasignación segura
-- ---------------------------------------------------------------------
create or replace function public.delete_category_safely(
  p_category_id uuid,
  p_replacement_id uuid default null
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_category public.categories;
  v_replacement public.categories;
  v_tx_count integer;
  v_budget_count integer;
  v_recurring_count integer;
  v_budget record;
  v_existing uuid;
  v_alloc record;
  v_existing_alloc uuid;
begin
  select * into v_category
    from public.categories
   where id = p_category_id and user_id = auth.uid();
  if not found then
    raise exception 'Categoría no encontrada.' using errcode = 'P0002';
  end if;
  if v_category.system_key is not null then
    raise exception 'Esta categoría es fija y no se puede eliminar.' using errcode = '22023';
  end if;

  select count(*) into v_tx_count from public.transactions
   where category_id = p_category_id and user_id = auth.uid();
  select count(*) into v_budget_count from public.budgets
   where category_id = p_category_id and user_id = auth.uid();
  select count(*) into v_recurring_count from public.recurring_expenses
   where category_id = p_category_id and user_id = auth.uid();

  if p_replacement_id is not null then
    if p_replacement_id = p_category_id then
      raise exception 'La categoría de reemplazo debe ser diferente.' using errcode = '22023';
    end if;
    select * into v_replacement
      from public.categories
     where id = p_replacement_id and user_id = auth.uid();
    if not found then
      raise exception 'Categoría de reemplazo no encontrada.' using errcode = 'P0002';
    end if;
    if v_replacement.kind <> v_category.kind then
      raise exception 'La categoría de reemplazo debe ser del mismo tipo.' using errcode = '22023';
    end if;

    update public.transactions
       set category_id = p_replacement_id
     where category_id = p_category_id and user_id = auth.uid();
    update public.recurring_expenses
       set category_id = p_replacement_id
     where category_id = p_category_id and user_id = auth.uid();

    for v_budget in
      select * from public.budgets
       where category_id = p_category_id and user_id = auth.uid()
    loop
      select id into v_existing
        from public.budgets
       where user_id = auth.uid()
         and year = v_budget.year
         and month = v_budget.month
         and category_id = p_replacement_id;
      if v_existing is not null then
        for v_alloc in
          select * from public.budget_allocations
           where budget_id = v_budget.id and user_id = auth.uid()
        loop
          select id into v_existing_alloc
            from public.budget_allocations
           where budget_id = v_existing and period = v_alloc.period and user_id = auth.uid();
          if v_existing_alloc is not null then
            update public.budget_allocations
               set amount = amount + v_alloc.amount
             where id = v_existing_alloc;
          else
            update public.budget_allocations
               set budget_id = v_existing
             where id = v_alloc.id;
          end if;
        end loop;
        update public.budgets set amount = amount + v_budget.amount where id = v_existing;
        delete from public.budgets where id = v_budget.id;
      else
        update public.budgets set category_id = p_replacement_id where id = v_budget.id;
      end if;
    end loop;
  else
    if v_tx_count > 0 or v_budget_count > 0 or v_recurring_count > 0 then
      raise exception 'La categoría tiene registros asociados. Reasígnalos a otra categoría o archívala.'
        using errcode = '22023';
    end if;
  end if;

  delete from public.categories
   where id = p_category_id and user_id = auth.uid();
end;
$$;

-- ---------------------------------------------------------------------
-- 5. RLS, permisos y triggers de las tablas nuevas
-- ---------------------------------------------------------------------
do $$
declare
  target record;
begin
  for target in
    select * from (values ('reserve_targets', 'user_id'), ('reserve_allocations', 'user_id'))
      as t (table_name, owner_column)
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

revoke all on public.reserve_targets, public.reserve_allocations from anon;
grant select, insert, update, delete on public.reserve_targets, public.reserve_allocations
  to authenticated;

revoke all on function public.register_loan_income(numeric, date, text, uuid, text) from public, anon;
revoke all on function public.delete_category_safely(uuid, uuid) from public, anon;
revoke all on function public.validate_reserve_allocation() from public, anon, authenticated;
revoke all on function public.validate_reserve_target() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;

grant execute on function public.register_loan_income(numeric, date, text, uuid, text) to authenticated;
grant execute on function public.delete_category_safely(uuid, uuid) to authenticated;
