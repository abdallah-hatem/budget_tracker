# "Count profit as income" switch — implementation report (2026-12-07)

Base: `8db87db` (the worktree had merge-base `75cb198`, so it was `git reset --hard 8db87db` as instructed).
Nothing was pushed, deployed, migrated (locally or on prod), or OTA'd.

## What it does

- New per-category switch **"Count profit as income"** (`categories.count_gain`, default `true`), custom categories only, shown in the Settings → Categories editor **only while "Don't count in totals" is on**. Hint: "Turn off for savings circles (gameya) and money you only get back, never profit." AR: «احتساب الربح كدخل» / «أوقفه للجمعيات والأموال التي تستردها فقط دون أي ربح.» Same switch style and RTL handling (`row-reverse`, right-aligned text) as the existing one — both now render through one `SwitchRow` helper.
- Saved as `count_gain`. When "Don't count in totals" is turned off the form saves `count_gain: true` (back to the default), so re-flagging later starts clean. A category loaded without the field (older on-device cache / DB before the migration) is treated as ON.
- **Gain rule** (still only in `src/features/categories/gains.ts`): `recognizeGains`, `gainTransactions`, `investedAsOf` and the new `balancesAsOf` take a `noGain` set (default: the live registry's `noGainSlugs()`), passed the same way `excluded` is. A no-gain category never produces a gain row, so nothing in it is ever income or spending, in any month, on the dashboard and on Statistics.
- **Not counted card**: for no-gain categories the balance is reported both ways at the month's end — `E£ X still invested` when paid > received (as before), `E£ X still to pay` when received > paid (new, AR «متبقٍ للدفع»). Gain-on categories are unchanged.
- **Mixed month (decision):** balances are computed **per category** and summed into two separate totals, `invested` and `toPay`, rendered as **two separate lines** under the out · back · gain line, each only when > 0. They are never netted: money owed on a gameya and money tied up in an investment are two different facts, and netting them would hide both. The out · back line still sums every flagged category (as before); gain only comes from gain-on categories.
- "Include not-counted" switch: untouched. ON = raw face value for all flagged categories (no gain rows at all); OFF = the rules.

## Verified unchanged (not assumed)

- Budgets (`useBudgets.ts:73`) and the widget (`snapshot.ts:66`) only sum `type === 'expense'` rows through `countsInTotals`, which drops every flagged category regardless of `count_gain`; gain rows are income and never reach them.
- Server `budget-check` sums expenses only and drops slugs from `getExcludedCategorySlugs` (`exclude_from_totals = true`), independent of `count_gain`. No change, no redeploy needed for this feature.
- `useFlaggedHistory` fetches by the excluded set, which `count_gain` does not change; the dashboard / statistics memos already depend on `categoriesVersion`, so toggling the switch recomputes.

## Migration — `supabase/migrations/0026_category_count_gain.sql`

0026 is the next free number across all branches (`git log --all --name-only --format= -- supabase/migrations | grep -o '/[0-9]\{4\}_' | sort -u` ended at `/0025_`).

```sql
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
```

**Deploy order matters:** push this migration **before** shipping the OTA. `listCustomCategories` now selects `count_gain`; without the column that query errors and custom categories fall back to the on-device cache.

## Files changed

- New: `supabase/migrations/0026_category_count_gain.sql`
- New tests: `src/features/categories/__tests__/countGain.test.tsx`, `src/features/categories/__tests__/CategoriesSection.test.tsx`
- Changed: `src/types/index.ts`, `src/lib/categories.ts` (`noGainSlugs()`), `src/lib/i18n.ts`, `src/features/categories/{api.ts,gains.ts,CategoriesSection.tsx}`, `src/features/dashboard/{summary.ts,useMonthSummary.ts,NotCountedCard.tsx}`
- Changed tests (only the `NotCounted` shape gained `toPay: 0`): `src/features/categories/__tests__/{gains,excludeFromTotals}.test.ts`, `src/features/dashboard/useMonthSummary.test.tsx`, `app/(tabs)/__tests__/dashboard.test.tsx`

## Tests (real output)

**Before the change** (new tests written first, against the untouched code):

```
$ npx jest src/features/categories/__tests__/countGain.test.tsx src/features/categories/__tests__/CategoriesSection.test.tsx
Test Suites: 2 failed, 2 total
Tests:       14 failed, 14 total
  e.g. Expected: 0  Received: 1   (gameya: a gain row was recognised)
       TypeError: (0 , _gains.balancesAsOf) is not a function
```

(The two count_gain-on regression cases failed then only because `balancesAsOf` did not exist yet; their gain assertions describe the old behaviour.)

**Mutation check of the no-gain branch** (temporarily `if (false && noGain.has(slug))` in `recognizeGains`, then restored):

```
$ npx jest src/features/categories/__tests__/countGain.test.tsx
    ✕ never recognises any gain, in any month
    ✕ card: still invested before the payout, still to pay after it (counting down), then invested 5,000
    ✕ renders "E£ 20,000.00 still to pay" in the payout month, no gain, no invested
    ✕ renders "still invested 5,000" after all 10 payments, and no to-pay line
    ✕ Arabic label for still to pay
    ✓ count_gain = true → 20k gain on the payout, exactly as before
    ✓ count_gain absent (pre-migration cache) → 20k gain on the payout, exactly as before
    ✕ only the investment recognises gain; both balances are kept apart, never netted
    ✕ renders gain, still invested and still to pay as separate lines
Tests:       7 failed, 2 passed, 9 total
```

(A first version of the "still invested 5,000" render test passed under this mutation because `/5,000/` also matched "25,000"; the amount matchers were made exact.)

**After:**

```
$ npx jest src/features/categories src/features/dashboard 'app/\(tabs\)/__tests__/dashboard' 'app/\(tabs\)/__tests__/settings' src/features/stats src/features/budgets/__tests__/useBudgets.test.tsx src/features/widget src/lib/__tests__/categories src/lib/__tests__/seedParity
Test Suites: 19 passed, 19 total
Tests:       154 passed, 154 total

$ npx tsc --noEmit
tsc exit 0
```

**Coverage:**
- Gameya (5k × 10, 45k payout in May, count_gain off): no gain row in any month (Jan–Dec), income and spending 0 every month; card: invested 5k/10k/15k/20k (Jan–Apr), to pay 20k/15k/10k/5k (May–Aug), nothing (Sep), invested 5k (Oct). Rendered "still to pay" EN + AR, and "still invested 5,000" with no to-pay line.
- Same rows with count_gain true and with the field absent: 20k gain on the payout, never reversed; invested 5k in June, 25k in October.
- Mix in May: investment (100k out Apr, 120k back, 50k reinvested) + gameya → one 20k gain row (investment only), income 20k, spending 0, card `{ out 55k, back 165k, gain 20k, invested 50k, toPay 20k }`, three separate lines rendered.
- Editor: switch hidden until "Don't count in totals" is on, defaults on, saves `count_gain: false` on create; hides again when unflagged and saves `count_gain: true`; edit loads `false` and saves the change; a category without the field loads as on; Arabic label.

## Not done / notes

- Migration not applied anywhere (local or prod); no function deploys; no OTA.
- Not exercised on a device or simulator — covered by unit/component tests only.
- The `budget-check` server is unchanged by design (spending-only); it does not read `count_gain`.
