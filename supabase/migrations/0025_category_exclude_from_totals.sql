-- 0025_category_exclude_from_totals.sql
-- Per-category "Don't count in totals" switch, for money that is MOVED rather
-- than spent or earned (e.g. an investment: pay 100k out, get 120k back).
-- Transactions in a flagged category still appear in every list, but are left
-- out of spent/income totals, the category breakdown, statistics, budgets and
-- the server budget alerts — the same exclusion internal transfers get.
--
-- Custom categories only: the flag is a column on the user's own rows in
-- public.categories. Built-ins (user_id is null) keep the default false; the
-- existing categories_update_own policy (using/with check user_id = auth.uid())
-- already lets an owner set it on their own rows and blocks it on built-ins.

alter table public.categories
  add column if not exists exclude_from_totals boolean not null default false;

comment on column public.categories.exclude_from_totals is
  'When true, transactions in this (custom) category are kept out of totals, stats, budgets and budget alerts, but still listed.';
