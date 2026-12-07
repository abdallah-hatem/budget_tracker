-- 0027_loans.sql — "Lent money" (docs/specs/2026-12-07-lent-money.md, §8 "Lent money").
--
-- Data design:
--   * loans: one row per loan (friend's name, optional due date, optional note),
--     owner-only under RLS like every other user table.
--   * transactions.loan_id + loan_role link REAL transactions to a loan, so
--     account balances move with no change to the balance formula:
--       lend            expense  money out to the friend         (never spending)
--       repay           income   money back from the friend      (never income)
--       forgive         expense  the forgiven remainder          (IS spending)
--       forgive_offset  income   same amount, same account,      (never income,
--                                same day — keeps balances put    hidden from lists)
--   * loan_linked marks an existing payment the user picked; deleting the loan
--     puts it back in loan_original_category instead of deleting it.
--   * Two system categories, loan_out / loan_in, hold lend and repay rows. The
--     app never offers them in a picker or to the AI.
--   * A guard trigger refuses, under a lock on the loan row, anything that would
--     make the loan owe less than zero (over-repayment, a second forgive, a
--     double-tapped save), a pending row, a paired transfer, a wrong type, a
--     second lend, and re-linking a row that already belongs to another loan;
--     also future dates, a repayment before the lend date, and a forgive
--     offset that doesn't mirror the loan's single forgiveness.
--   * A delete guard: on its own, only a repayment of an open (not forgiven)
--     loan can be deleted or unlinked; everything else goes with the whole
--     loan (delete_loan).
--   * create_loan() makes the loan and its money out in one transaction.
--
-- Not pushed to production with this change (local only).

-- ---------------------------------------------------------------------------
-- System categories (mirrored in supabase/seed.sql, src/lib/categories.ts
-- SYSTEM_CATEGORIES, src/lib/categoryStyle.ts, _shared/categories.ts SYSTEM_SLUGS)
-- ---------------------------------------------------------------------------
insert into public.categories (slug, name_en, name_ar, kind, icon, color, sort_order) values
  ('loan_out', 'Loan',           'Loan',           'expense', 'hand-coin-outline', '#6B7672', 900),
  ('loan_in',  'Loan paid back', 'Loan paid back', 'income',  'hand-coin-outline', '#6B7672', 900)
on conflict (slug) do update set
  name_en = excluded.name_en,
  name_ar = excluded.name_ar,
  kind = excluded.kind,
  icon = excluded.icon,
  color = excluded.color,
  sort_order = excluded.sort_order;

-- ---------------------------------------------------------------------------
-- loans
-- ---------------------------------------------------------------------------
create table if not exists public.loans (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (name = btrim(name) and char_length(name) between 1 and 40),
  due_date   date,
  note       text check (note is null or char_length(note) <= 200),
  created_at timestamptz not null default now(),
  -- Target of the (loan_id, user_id) foreign key below: a transaction can only
  -- point at a loan of the same user.
  constraint loans_id_user_key unique (id, user_id)
);

create index if not exists loans_user_idx on public.loans (user_id);

alter table public.loans enable row level security;

drop policy if exists "loans_select_own" on public.loans;
create policy "loans_select_own" on public.loans for select to authenticated
  using ( (select auth.uid()) = user_id );
drop policy if exists "loans_insert_own" on public.loans;
create policy "loans_insert_own" on public.loans for insert to authenticated
  with check ( (select auth.uid()) = user_id );
drop policy if exists "loans_update_own" on public.loans;
create policy "loans_update_own" on public.loans for update to authenticated
  using ( (select auth.uid()) = user_id ) with check ( (select auth.uid()) = user_id );
drop policy if exists "loans_delete_own" on public.loans;
create policy "loans_delete_own" on public.loans for delete to authenticated
  using ( (select auth.uid()) = user_id );

-- ---------------------------------------------------------------------------
-- transactions → loan link
-- ---------------------------------------------------------------------------
alter table public.transactions
  add column if not exists loan_id uuid,
  add column if not exists loan_role text,
  add column if not exists loan_linked boolean not null default false,
  add column if not exists loan_original_category text;

-- The loan screens insert rows without naming the user (like sms_rules); the
-- owner-only RLS check then needs user_id filled from the caller's JWT.
alter table public.transactions alter column user_id set default auth.uid();

alter table public.transactions drop constraint if exists transactions_loan_fk;
alter table public.transactions
  add constraint transactions_loan_fk foreign key (loan_id, user_id)
  references public.loans (id, user_id);

alter table public.transactions drop constraint if exists transactions_loan_role_ck;
alter table public.transactions
  add constraint transactions_loan_role_ck check (
    loan_role is null or loan_role in ('lend', 'repay', 'forgive', 'forgive_offset')
  );

alter table public.transactions drop constraint if exists transactions_loan_pair_ck;
alter table public.transactions
  add constraint transactions_loan_pair_ck check ((loan_id is null) = (loan_role is null));

create index if not exists transactions_loan_idx
  on public.transactions (loan_id) where loan_id is not null;

comment on column public.transactions.loan_id is
  'Lent money: the loan this row belongs to. Loan money (lend/repay/forgive_offset) never counts in any total; the forgive row does.';

-- ---------------------------------------------------------------------------
-- Guard: a loan never owes less than zero, and loan rows stay well-formed.
--
-- Dates: the server doesn't know the user's time zone, so "not in the future"
-- and "not before the lend day" (checked by local day in the app) are enforced
-- here with a one-day tolerance — enough to refuse a wrong date, never enough
-- to refuse a right one in any time zone.
--
-- delete_loan sets the transaction-local flag app.deleting_loan = 'on'; while
-- it is on, unlinking and deleting loan rows are allowed.
-- ---------------------------------------------------------------------------
create or replace function public.loan_transaction_guard()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_lent      numeric(14, 2);
  v_back      numeric(14, 2);
  v_forgiven  numeric(14, 2);
  v_lends     int;
  v_forgives  int;
  v_offsets   int;
  v_lend_at   timestamptz;
  v_forgive_amt  numeric(14, 2);
  v_forgive_acct uuid;
  v_new_amt   numeric(14, 2);
begin
  -- Taking a row OUT of its loan (unlink): only a repayment of a loan that
  -- hasn't been forgiven, unless delete_loan is running.
  if tg_op = 'UPDATE' and old.loan_id is not null and new.loan_id is null
     and coalesce(current_setting('app.deleting_loan', true), '') <> 'on' then
    if old.loan_role <> 'repay' then
      raise exception 'loan_row_locked' using errcode = 'P0001';
    end if;
    perform 1 from public.loans where id = old.loan_id for update;
    if exists (select 1 from public.transactions
                where loan_id = old.loan_id and loan_role = 'forgive' and status = 'confirmed') then
      raise exception 'loan_forgiven' using errcode = 'P0001';
    end if;
  end if;

  if new.loan_id is null then
    return new;
  end if;

  if tg_op = 'UPDATE' and old.loan_id is not null and old.loan_id is distinct from new.loan_id then
    raise exception 'loan_already_linked' using errcode = 'P0001';
  end if;
  if new.status <> 'confirmed' then
    raise exception 'loan_pending' using errcode = 'P0001';
  end if;
  if new.is_internal_transfer then
    raise exception 'loan_internal_transfer' using errcode = 'P0001';
  end if;
  if (new.loan_role in ('lend', 'forgive') and new.type <> 'expense')
     or (new.loan_role in ('repay', 'forgive_offset') and new.type <> 'income') then
    raise exception 'loan_wrong_type' using errcode = 'P0001';
  end if;
  if new.occurred_at > now() + interval '1 day' then
    raise exception 'loan_future_date' using errcode = 'P0001';
  end if;

  -- Serialise every write to this loan: a second, concurrent repayment waits
  -- here and then sees the first one in the sums below.
  perform 1 from public.loans where id = new.loan_id for update;

  select
    coalesce(sum(amount) filter (where loan_role = 'lend'), 0),
    coalesce(sum(amount) filter (where loan_role = 'repay'), 0),
    coalesce(sum(amount) filter (where loan_role = 'forgive'), 0),
    count(*) filter (where loan_role = 'lend'),
    count(*) filter (where loan_role = 'forgive'),
    count(*) filter (where loan_role = 'forgive_offset'),
    min(occurred_at) filter (where loan_role = 'lend'),
    max(amount) filter (where loan_role = 'forgive'),
    (array_agg(account_id) filter (where loan_role = 'forgive'))[1]
  into v_lent, v_back, v_forgiven, v_lends, v_forgives, v_offsets, v_lend_at, v_forgive_amt, v_forgive_acct
  from public.transactions
  where loan_id = new.loan_id
    and status = 'confirmed'
    and id <> new.id;

  v_new_amt := new.amount;
  if new.loan_role = 'lend' then
    if v_lends > 0 then
      raise exception 'loan_second_lend' using errcode = 'P0001';
    end if;
    v_lent := v_lent + v_new_amt;
  elsif new.loan_role = 'repay' then
    if v_lend_at is not null and new.occurred_at <= v_lend_at - interval '1 day' then
      raise exception 'loan_before_lend' using errcode = 'P0001';
    end if;
    v_back := v_back + v_new_amt;
  elsif new.loan_role = 'forgive' then
    if v_forgives > 0 then
      raise exception 'loan_already_forgiven' using errcode = 'P0001';
    end if;
    v_forgiven := v_forgiven + v_new_amt;
  elsif new.loan_role = 'forgive_offset' then
    -- The offset only ever mirrors the loan's single forgiveness (same amount,
    -- same account), once. It is inserted in the same statement, after it.
    if v_forgives <> 1 or v_offsets > 0
       or v_forgive_amt is distinct from new.amount
       or v_forgive_acct is distinct from new.account_id then
      raise exception 'loan_bad_offset' using errcode = 'P0001';
    end if;
  end if;

  -- Money back / forgiven before anything was lent, or beyond what is owed.
  if new.loan_role in ('repay', 'forgive') and v_lent = 0 then
    raise exception 'loan_overpaid' using errcode = 'P0001';
  end if;
  if v_lent - v_back - v_forgiven < 0 then
    raise exception 'loan_overpaid' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

-- Named to sort AFTER transactions_set_default_account (0004): BEFORE row
-- triggers fire in name order, and the offset/account checks must see the
-- account the default-account trigger fills in.
drop trigger if exists transactions_loan_guard on public.transactions;
drop trigger if exists transactions_zz_loan_guard on public.transactions;
create trigger transactions_zz_loan_guard
  before insert or update of loan_id, loan_role, amount, type, status, is_internal_transfer, occurred_at
  on public.transactions
  for each row execute function public.loan_transaction_guard();

-- ---------------------------------------------------------------------------
-- Delete guard: a signed-in user can delete a single repayment of an open
-- loan, nothing else that belongs to a loan — the money out, the forgiveness
-- and its offset go only with the whole loan (delete_loan), and a forgiven
-- loan's repayments are fixed (removing one would reopen it with no way to
-- forgive again). Deletes with no signed-in user (the auth.users cascade, the
-- service role) are not checked.
-- ---------------------------------------------------------------------------
create or replace function public.loan_transaction_delete_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- pg_trigger_depth() > 1: a cascade (deleting the user, or the loan via its
  -- FK) removes every row, so nothing is left to protect.
  if old.loan_id is null
     or auth.uid() is null
     or pg_trigger_depth() > 1
     or coalesce(current_setting('app.deleting_loan', true), '') = 'on' then
    return old;
  end if;
  if old.loan_role <> 'repay' then
    raise exception 'loan_row_locked' using errcode = 'P0001';
  end if;
  perform 1 from public.loans where id = old.loan_id for update;
  if exists (select 1 from public.transactions
              where loan_id = old.loan_id and loan_role = 'forgive' and status = 'confirmed') then
    raise exception 'loan_forgiven' using errcode = 'P0001';
  end if;
  return old;
end;
$$;

drop trigger if exists transactions_loan_delete_guard on public.transactions;
create trigger transactions_loan_delete_guard
  before delete on public.transactions
  for each row execute function public.loan_transaction_delete_guard();

-- ---------------------------------------------------------------------------
-- create_loan — the loan and its money out in ONE transaction, so a loan can
-- never exist without its lend row. Either inserts a new confirmed expense
-- (p_txn_id null) or links the caller's existing confirmed expense p_txn_id,
-- keeping its category in loan_original_category. Returns the loan.
-- SECURITY INVOKER: runs under the caller's RLS and the guard trigger.
-- ---------------------------------------------------------------------------
create or replace function public.create_loan(
  p_name        text,
  p_due_date    date,
  p_note        text,
  p_amount      numeric default null,
  p_occurred_at timestamptz default null,
  p_account_id  uuid default null,
  p_txn_id      uuid default null
)
returns public.loans
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_loan public.loans;
  v_found int;
begin
  insert into public.loans (name, due_date, note)
  values (p_name, p_due_date, p_note)
  returning * into v_loan;

  if p_txn_id is null then
    if p_amount is null or p_occurred_at is null then
      raise exception 'loan_missing_amount' using errcode = 'P0001';
    end if;
    insert into public.transactions
      (type, amount, currency, category_slug, source, status, occurred_at, account_id, loan_id, loan_role)
    values
      ('expense', p_amount, 'EGP', 'loan_out', 'text', 'confirmed', p_occurred_at, p_account_id, v_loan.id, 'lend');
  else
    update public.transactions
       set loan_original_category = category_slug,
           category_slug = 'loan_out',
           loan_id = v_loan.id,
           loan_role = 'lend',
           loan_linked = true
     where id = p_txn_id
       and user_id = auth.uid()
       and type = 'expense'
       and status = 'confirmed'
       and loan_id is null;
    get diagnostics v_found = row_count;
    if v_found <> 1 then
      raise exception 'loan_link_not_allowed' using errcode = 'P0001';
    end if;
  end if;

  return v_loan;
end;
$$;

grant execute on function public.create_loan(text, date, text, numeric, timestamptz, uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- delete_loan — atomically: linked payments go back to their original
-- category (or the matching "Other" when that category is gone), every other
-- row of the loan (created money out/back, forgiveness + offset) is deleted,
-- then the loan. A loan that no longer exists is a no-op. SECURITY INVOKER:
-- runs under the caller's RLS, so it can only touch the caller's own rows.
-- ---------------------------------------------------------------------------
create or replace function public.delete_loan(p_loan_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  -- Transaction-local: lets the guards above allow unlinking / deleting this
  -- loan's rows for the rest of this call only.
  perform set_config('app.deleting_loan', 'on', true);

  update public.transactions t
     set category_slug = coalesce(
           (select c.slug from public.categories c where c.slug = t.loan_original_category),
           case when t.type = 'income' then 'other_income' else 'other_expense' end),
         loan_id = null,
         loan_role = null,
         loan_linked = false,
         loan_original_category = null
   where t.loan_id = p_loan_id
     and t.loan_linked
     and t.user_id = auth.uid();

  delete from public.transactions
   where loan_id = p_loan_id
     and user_id = auth.uid();

  delete from public.loans
   where id = p_loan_id
     and user_id = auth.uid();

  perform set_config('app.deleting_loan', 'off', true);
end;
$$;

grant execute on function public.delete_loan(uuid) to authenticated;
