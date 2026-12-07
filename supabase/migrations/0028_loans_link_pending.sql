-- 0028_loans_link_pending.sql — put a PENDING item straight into a loan
-- (docs/specs/2026-12-07-lent-money.md, "2026-12-08 — pending items and
-- closable sheets"; §6, §8 "Lent money", §12 rules 2, 13, 18).
--
-- 0027 is live in production and is NOT edited. This migration only replaces
-- two functions with `create or replace`, so it is idempotent and safe to run
-- again. Nothing else from 0027 changes:
--   * trigger transactions_zz_loan_guard (sorts after
--     transactions_set_default_account) and its column list are untouched —
--     a trigger calls its function by name, so it picks up the new body;
--   * the delete guard, pg_trigger_depth() cascades, app.deleting_loan,
--     delete_loan() and the transactions.user_id default (auth.uid()) for RLS
--     are untouched.
--
-- What changes:
--   1. create_loan(p_txn_id => …) may link the caller's PENDING expense. The
--      same UPDATE confirms it (status = 'confirmed') and clears raw_text —
--      exactly what Confirm on the Pending screen does (§6; the 0013 trigger
--      clear_raw_text_on_confirm clears raw_text on every confirmed row, and
--      this update clears it explicitly too). Paired internal transfers are
--      still refused.
--   2. loan_transaction_guard(): a row may get a loan_id only if, after the
--      write, it is confirmed. So a pending row can be linked ONLY by the same
--      UPDATE that sets status = 'confirmed' (that is how the app's repayment
--      link — a plain UPDATE of transactions — does it); a pending row that
--      stays pending while getting a loan_id is still refused (loan_pending).
--      Any row that belongs to a loan never keeps message text: the guard
--      nulls raw_text in the same write. Every other 0027 rule is unchanged.

-- ---------------------------------------------------------------------------
-- Guard (same as 0027, plus the explicit pending → confirmed rule and the
-- raw_text clear).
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

  -- Linking a PENDING row: allowed only when this same UPDATE confirms it.
  -- (Written out for clarity; the general check below says the same thing.)
  if tg_op = 'UPDATE' and old.loan_id is null and old.status = 'pending'
     and new.status is distinct from 'confirmed' then
    raise exception 'loan_pending' using errcode = 'P0001';
  end if;
  -- A loan row is always confirmed: a pending insert, or setting a linked row
  -- back to pending, is refused.
  if new.status <> 'confirmed' then
    raise exception 'loan_pending' using errcode = 'P0001';
  end if;
  -- Confirmed loan money never keeps the original message text (§12 rule 13),
  -- whatever the trigger order.
  new.raw_text := null;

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

-- ---------------------------------------------------------------------------
-- create_loan — as 0027, but p_txn_id may name a PENDING expense: the same
-- UPDATE links it, confirms it and clears its message text.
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
           loan_linked = true,
           -- Confirm, exactly as the Pending screen does (§6, §12 rule 13).
           status = 'confirmed',
           raw_text = null
     where id = p_txn_id
       and user_id = auth.uid()
       and type = 'expense'
       and status in ('confirmed', 'pending')
       and not is_internal_transfer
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
