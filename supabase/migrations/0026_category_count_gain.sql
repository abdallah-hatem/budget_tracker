-- 0026_category_count_gain.sql
-- Per-category "Count profit as income" switch, for categories flagged
-- "Don't count in totals" (0025). When true (the default) the app keeps
-- recognising the money that comes back ABOVE what was paid in as income
-- (investments, stock bought to resell). When false nothing in the category
-- is ever income or spending — for a savings circle (gameya), where the payout
-- arrives before all the instalments are paid and is not profit.
--
-- Default TRUE, so every existing flagged category behaves exactly as before.
-- Custom categories only, like exclude_from_totals: built-ins (user_id is null)
-- keep the default, and the existing categories_update_own policy
-- (using/with check user_id = auth.uid()) already lets an owner set it on their
-- own rows. RLS is unchanged. The server (budget-check) does not read it: it
-- only handles spending, and flagged outflows are already left out.

alter table public.categories
  add column if not exists count_gain boolean not null default true;

comment on column public.categories.count_gain is
  'For a (custom) category with exclude_from_totals: when true, money returned above what was paid in counts as income; when false, nothing in it is ever income or spending.';
