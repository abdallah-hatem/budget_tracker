# "Don't count in totals" categories — implementation report (2026-11-14)

Base: `7b50e0b` (the worktree branch had merge-base `75cb198`, so it was `git reset --hard 7b50e0b` as instructed).
Nothing was pushed, deployed, migrated on prod, or OTA'd.

## What it does

- A **custom** category can be flagged `exclude_from_totals` ("Don't count in totals", Settings → Categories editor, with the hint "For money you move, like investments or savings — it stays in your list."). Its rows show a "· Not counted" tag in the custom-category list.
- Flagged transactions **still appear** in the transactions list, pending, and the dashboard's recent list (those filters were not touched).
- Flagged outflows never count as spending. Flagged inflows count as income **only for the gain** — the part returned above what was paid in (scope change from the coordinator).
- Excluded from: dashboard spent/income totals + donut + by-category, statistics (all ranges), budgets progress (`useBudgets`, overall and per-category), the iOS widget snapshot, and the server `budget-check` (budgets and the spike/frequency insights).
- Dashboard "Not counted" card (only when the month has flagged rows): `−E£ 100,000.00 out · +E£ 120,000.00 back · +E£ 20,000.00 gain`, plus `E£ X still invested` when that's above 0. Gain shows only when it's above 0. The amounts use the existing `Money` component, so they get two decimals and respect the "hide amounts" mask. EN + AR, RTL via `row-reverse`.
- Dashboard "Include not-counted" pill under the hero (only when the month has flagged rows). OFF (default) = the rules above. ON = raw face-value totals exactly as before the feature (no gain logic). Saved on the device in AsyncStorage, using the same pattern as `budgets/showOnHome.ts`. Dashboard only.
- Flagged categories now show in **both** the expense and income pickers (`pickerCategories`). Without that, a return could never be recorded in the same category as the payment, and no gain could ever be recognised. The merged expense+income lists in SMS rules and notification quick-actions are de-duplicated. The budgets picker hides flagged categories, because a budget on one would always stay at 0.

## Where the flag lives and why

A column `public.categories.exclude_from_totals boolean not null default false`. It's **custom categories only.**

- The server needs the flag (`budget-check` runs server-side), so the device-level AsyncStorage approach used by "hide categories" (`hidden_categories_v1`) won't work.
- Built-in categories are global rows (`user_id is null`). Supporting them per user would need a new per-user table plus RLS, and a join in `budget-check`. That isn't cheap, so I left it out. The existing `categories_update_own` policy (`using/with check user_id = auth.uid()`) already lets an owner set the flag on their own rows, and it blocks the flag on built-ins. RLS is unchanged.

## Migration — `supabase/migrations/0025_category_exclude_from_totals.sql`

0025 is the next free number across all branches (`git log --all … | sort -u` ended at `0024_`).

```sql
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
```

**Deploy order matters:** push this migration **before** shipping the OTA. The client now selects `exclude_from_totals` in `listCustomCategories`. Without the column that query errors, and custom categories would fall back to the on-device cache. `budget-check` has its own fallback: if the lookup errors, it treats nothing as excluded. `budget-check` must also be redeployed to pick up its change.

## One rule, one place

- `countsInTotals(txn, excluded?)` in `src/lib/categories.ts` is the shared predicate. It returns false for internal transfers and flagged slugs, and true for synthetic gain rows. It replaced every `is_internal_transfer` check that aggregates totals: `summary.ts`, `statsRanges.ts`, `statsCompute.ts`, `snapshot.ts`, `useBudgets.ts`. The registry keeps the set of flagged slugs, rebuilt in `setCustomCategories`.
- `recognizeGains(txns) → { gainsByTxnId, investedBySlug }` in `src/features/categories/gains.ts` holds the gain rule. It works per flagged category, sorts by occurred_at then created_at, and does its maths in integer cents. It keeps a high-water mark of gain already recognised. A return below principal is never a loss.
  - `gainTransactions(history, period)` turns the recognised gains into synthetic income rows (`is_recognized_gain: true`, client-only and never stored). Each row is attributed to the flagged category, on the date of the row that produced the gain. These rows are fed **only to aggregators**, never to lists.
  - `investedAsOf(history, before)` gives "still invested" as of the end of the month.
- **History coverage:** a month's gain depends on rows from earlier months. The new hook `useFlaggedHistory()` fetches the flagged categories' **full** confirmed history (`listTransactions({ category_slugs, status: 'confirmed' })`, a new `.in()` filter). It makes no request when no category is flagged, and re-fetches when the flags change. `useMonthSummary` (dashboard) and `app/statistics.tsx` both use it, and their `refresh` also refreshes the history. The widget and budgets are expense-only, so they need no history.
- `budget-check` is spending-only. It has a new dep, `getExcludedCategorySlugs(userId)`. A pure helper, `withoutExcluded(spend, excluded)`, removes flagged slugs from `byCategory` and subtracts them from `overall` in cents. Flagged slugs are also filtered out of the insight history.

## Files changed

- New: `supabase/migrations/0025_category_exclude_from_totals.sql`, `src/features/categories/gains.ts`, `src/features/categories/useFlaggedHistory.ts`, `src/features/dashboard/includeNotCounted.ts`, `src/features/dashboard/NotCountedCard.tsx`
- New tests: `src/features/categories/__tests__/excludeFromTotals.test.ts`, `src/features/categories/__tests__/gains.test.ts`, `src/features/dashboard/__tests__/includeNotCounted.test.ts`
- Changed:
  - Types and lib: `src/types/index.ts`, `src/lib/categories.ts`, `src/lib/i18n.ts`
  - Categories: `src/features/categories/{api.ts,CategoriesSection.tsx,hiddenCategories.ts}`
  - Dashboard: `src/features/dashboard/{summary.ts,useMonthSummary.ts}`
  - Stats: `src/features/stats/{statsRanges.ts,statsCompute.ts}`
  - Widget: `src/features/widget/{snapshot.ts,sync.ts}`
  - Budgets: `src/features/budgets/useBudgets.ts`
  - Transactions: `src/features/transactions/api.ts`
  - Pickers: `src/features/{rules/SmsRulesSection.tsx,notifications/NotificationActionsSection.tsx}`
  - Screens: `app/(tabs)/index.tsx`, `app/statistics.tsx`, `app/budgets.tsx`
  - Server: `supabase/functions/budget-check/index.ts`
- Changed tests: `src/features/dashboard/useMonthSummary.test.tsx`, `src/features/budgets/__tests__/useBudgets.test.tsx`, `app/(tabs)/__tests__/dashboard.test.tsx`, `supabase/functions/tests/budget_check_test.ts`

## Tests (real output)

**Before the change** (new tests written first, against the untouched code):

```
$ npx jest src/features/categories/__tests__/excludeFromTotals.test.ts src/features/dashboard/useMonthSummary.test.tsx src/features/budgets/__tests__/useBudgets.test.tsx
Test Suites: 3 failed, 3 total
Tests:       17 failed, 6 passed, 23 total
  e.g. Expected: 350  Received: 100350   (spent total)
       Expected: 5000 Received: 125000   (income total)
       Expected: "E£ 350" Received: "E£ 100,350"   (widget)
       Expected: 300  Received: 100300   (overall budget)
       Expected: 0    Received: 100000   (per-category budget on a flagged category)

$ deno test --allow-all --no-check tests/budget_check_test.ts
FAILED | 24 passed | 4 failed      (all 4 new exclude_from_totals tests)
```

**Gain rule mutation check:** I temporarily disabled the gain branch in `recognizeGains`, then restored it.

```
$ npx jest src/features/categories/__tests__/gains.test.ts src/features/dashboard/useMonthSummary.test.tsx
Tests:       9 failed, 10 passed, 19 total
  (Oct/Nov example, order-independence, same-day reinvest, two partial returns, cents,
   gain in a different month, statistics gain, hook OFF/ON gain tests)
```

**The dashboard switch test caught a real race:** a tap made before the stored value had loaded was overwritten by that stale read. I fixed it in `getIncludeNotCounted`, where a write made during the read now wins. The same latent race exists in `budgets/showOnHome.ts`, which I didn't touch.

**After:**

```
$ npx jest src/features/categories src/features/dashboard src/features/budgets/__tests__/useBudgets.test.tsx src/features/stats src/features/widget 'app/\(tabs\)/__tests__/dashboard' src/lib/__tests__/categories src/lib/__tests__/seedParity src/features/rules 'app/\(tabs\)/__tests__/settings' app/__tests__/budgets
Test Suites: 19 passed, 19 total
Tests:       151 passed, 151 total

$ cd supabase/functions && deno test --allow-all tests/budget_check_test.ts
ok | 28 passed | 0 failed

$ npx tsc --noEmit
tsc exit 0
```

**Coverage:**
- Flagged expense left out of spent total and donut, but still in the list data.
- Flagged income left out of income totals.
- Stats ranges and `statsCompute` exclude flagged rows.
- Budgets exclude them, overall and per-category.
- Widget excludes them.
- `budget-check`: overall, per-category, insight, and unflagged-unchanged cases.
- "Not counted" figures are correct, and the card is absent when there are none.
- Gain rule:
  - The Oct/Nov example.
  - Same-day reinvest (both created_at orders).
  - Two partial returns of 60k each: the second recognises 20k.
  - Returns below principal: no gain, no loss.
  - A gain landing in a different month than the payment.
  - Cents.
- Unflagged categories are untouched.
- Switch: ON equals the pre-feature totals, OFF equals the new rules, it's hidden with no flagged rows, and the choice persists. Covered by a unit test and a dashboard test.
- Pickers: both kinds, no duplicates.

## Not done / notes

- Built-in categories can't be flagged (custom-only, see above).
- The migration was not applied anywhere, not even locally; I didn't need Docker. `budget-check` was not redeployed.
- `listTransactions` still relies on PostgREST's default row cap, which was already true before this change. A flagged category with more than about 1,000 rows would truncate the history the gain rule sees.
- If a hidden-from-home category is flagged, its "Not counted" figures and gain are skipped on the dashboard, to match `summarize()`.
