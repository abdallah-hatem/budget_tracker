/**
 * Pure aggregation for the per-category screens:
 *   - Screen 1 (`app/category/[slug]/index.tsx`): a year of month tiles.
 *   - Screen 2 (`app/category/[slug]/[month].tsx`): one month as a day calendar.
 *
 * No React, no I/O — feed it the category's FULL confirmed history (one fetch,
 * `listTransactions({ category_slug, status: 'confirmed' })`).
 *
 * Conventions shared with the dashboard and Statistics, so the numbers agree:
 *   - A month is the FINANCIAL month of `currentMonthKey` / `monthRange`
 *     (src/features/dashboard/monthRange.ts): LOCAL midnight boundaries,
 *     honouring the user's start-of-month day. Budgets' cycles are UTC
 *     (src/features/budgets/cycles.ts) — this view does NOT use them, so a
 *     month tile always equals the dashboard's figure for that month.
 *   - A day is the device-local calendar day (`localDayKey`, src/lib/day.ts).
 *   - Money is summed and compared in integer cents.
 *   - Only CONFIRMED rows count; one side of a matched internal transfer never
 *     counts, and neither does loan money (as `countsInTotals`).
 *
 * Which rows are "the amount":
 *   - expense category  → its expense rows;
 *   - income category   → its income rows;
 *   - "Don't count in totals" category (exclude_from_totals) → money OUT (its
 *     expense rows) is the main figure; money IN and the profit recognised by
 *     src/features/categories/gains.ts are reported beside it.
 */
import type { Category, Transaction, TxnType } from '../../types';
import { addMonth, currentMonthKey, monthRange, type MonthKey } from '../dashboard/monthRange';
import { localDayKey } from '../../lib/day';
import { isLoanMoney } from '../../lib/loanMoney';
import { gainTransactions } from '../categories/gains';
import { computeProgress } from '../budgets/progress';
import type { Budget, BudgetProgress } from '../budgets/types';

export type CategoryMode = 'expense' | 'income' | 'notCounted';

export type CategoryInfo = Pick<Category, 'slug' | 'kind' | 'exclude_from_totals' | 'count_gain'>;

export type PeriodStatus = 'past' | 'current' | 'future';

const toCents = (n: number): number => Math.round(n * 100);
const fromCents = (c: number): number => c / 100;

/** Months between two keys (b − a). */
function monthDiff(a: MonthKey, b: MonthKey): number {
  return (b.year - a.year) * 12 + (b.month - a.month);
}

export function categoryMode(category: CategoryInfo): CategoryMode {
  if (category.exclude_from_totals === true) return 'notCounted';
  return category.kind === 'income' ? 'income' : 'expense';
}

/** The transaction type whose sum is the screen's main figure. */
export function mainType(mode: CategoryMode): TxnType {
  return mode === 'income' ? 'income' : 'expense';
}

/** The category's real, countable rows (any type). */
function baseRows(txns: Transaction[], slug: string): Transaction[] {
  return txns.filter(
    (t) =>
      t.status === 'confirmed' &&
      t.category_slug === slug &&
      !t.is_internal_transfer &&
      !t.is_recognized_gain &&
      !isLoanMoney(t),
  );
}

function mainRows(txns: Transaction[], category: CategoryInfo): Transaction[] {
  const type = mainType(categoryMode(category));
  return baseRows(txns, category.slug).filter((t) => t.type === type);
}

function keyOf(t: Transaction, startDay: number): MonthKey {
  return currentMonthKey(new Date(t.occurred_at), startDay);
}

/** The category's MONTHLY category budget, if any (weekly ones don't map to a month). */
export function pickMonthlyBudget(budgets: Budget[], slug: string): Budget | null {
  return (
    budgets.find((b) => b.scope === 'category' && b.category_slug === slug && b.period === 'monthly') ??
    null
  );
}

/** Budgets apply to spending only; a not-counted category never has one. */
function effectiveBudget(category: CategoryInfo, budget: Budget | null | undefined): Budget | null {
  if (!budget || categoryMode(category) !== 'expense' || !(budget.amount > 0)) return null;
  return budget;
}

/**
 * The budget as it applied to month `key`: a budget only exists from the
 * financial month it was created in — earlier months never had one, so they
 * show no budget and never count as over. (No created_at → always applied.)
 */
function budgetForMonth(b: Budget | null, key: MonthKey, startDay: number): Budget | null {
  if (!b) return null;
  if (!b.created_at) return b;
  const since = currentMonthKey(new Date(b.created_at), startDay);
  return monthDiff(since, key) >= 0 ? b : null;
}

/** First month from an explicit "first transaction" instant, when given. */
function firstFrom(firstAt: string | null | undefined, startDay: number): MonthKey | null | undefined {
  if (firstAt === undefined) return undefined;
  return firstAt === null ? null : currentMonthKey(new Date(firstAt), startDay);
}

// ---------------------------------------------------------------------------
// "Where it went": group by the transaction's note (merchant/description).
// ---------------------------------------------------------------------------

export interface WhereItem {
  /** Display label (first spelling seen); null = rows without a note. */
  label: string | null;
  total: number;
  count: number;
  /** total / the rows' grand total, 0..1. */
  share: number;
}

/**
 * Group rows by note, trimmed and case-insensitive ("Talabat " = "talabat").
 * Rows with no note share one bucket (label null). Sorted by total desc, then
 * count desc, then label; capped to `limit`.
 */
export function whereItWent(rows: Transaction[], limit: number): WhereItem[] {
  const groups = new Map<string, { label: string | null; cents: number; count: number }>();
  let grandC = 0;
  for (const t of rows) {
    const trimmed = (t.note ?? '').trim();
    const key = trimmed.toLowerCase();
    const c = toCents(t.amount);
    grandC += c;
    const g = groups.get(key);
    if (g) {
      g.cents += c;
      g.count += 1;
    } else {
      groups.set(key, { label: trimmed === '' ? null : trimmed, cents: c, count: 1 });
    }
  }
  return Array.from(groups.values())
    .sort(
      (a, b) =>
        b.cents - a.cents || b.count - a.count || (a.label ?? '￿').localeCompare(b.label ?? '￿'),
    )
    .slice(0, limit)
    .map((g) => ({
      label: g.label,
      total: fromCents(g.cents),
      count: g.count,
      share: grandC > 0 ? g.cents / grandC : 0,
    }));
}

// ---------------------------------------------------------------------------
// Not-counted extras: money in + recognised profit for one financial month.
// ---------------------------------------------------------------------------

export interface NotCountedExtras {
  /** Income rows in the category this month. */
  in: number;
  /** Profit recognised this month; null when "Count profit as income" is off. */
  gain: number | null;
}

/**
 * Uses the ONE gain rule (gains.ts `gainTransactions`) over the category's
 * full history, scoped to this category's own flags (so the result does not
 * depend on the live registry).
 */
export function notCountedExtras(
  txns: Transaction[],
  category: CategoryInfo,
  key: MonthKey,
  startDay: number,
): NotCountedExtras {
  const { from, to } = monthRange(key, startDay);
  let inC = 0;
  for (const t of baseRows(txns, category.slug)) {
    if (t.type !== 'income') continue;
    const k = keyOf(t, startDay);
    if (k.year === key.year && k.month === key.month) inC += toCents(t.amount);
  }
  if (category.count_gain === false) return { in: fromCents(inC), gain: null };
  const flagged = new Set([category.slug]);
  const gains = gainTransactions(baseRows(txns, category.slug), { from, to }, flagged, new Set());
  const gainC = gains.reduce((s, g) => s + toCents(g.amount), 0);
  return { in: fromCents(inC), gain: fromCents(gainC) };
}

// ---------------------------------------------------------------------------
// Screen 1 — a year of month tiles.
// ---------------------------------------------------------------------------

export interface MonthTile {
  key: MonthKey;
  total: number;
  count: number;
  status: PeriodStatus;
  /** total / the year's highest month, 0..1 (heat-map strength). */
  intensity: number;
  /** Budget progress for the month (null without a budget, or a future month). */
  budget: BudgetProgress | null;
}

export interface YearView {
  year: number;
  mode: CategoryMode;
  /** Exactly 12 tiles, January → December (financial months). */
  months: MonthTile[];
  total: number;
  /**
   * Average over COMPLETE months only: before the current month and not before
   * the category's first transaction. null when there is none.
   */
  avgPerMonth: number | null;
  completeMonths: number;
  /** Highest month of the year (any non-future month with an amount). */
  highest: MonthTile | null;
  /** Lowest COMPLETE month (zero counts) since the first transaction. */
  lowest: MonthTile | null;
  /** Months that reached/went over the budget; null without a budget. */
  overBudgetMonths: number | null;
  /** Non-future months the budget applied to (the "of M" in "over in N of M"). */
  budgetMonths: number;
  budgetAmount: number | null;
  /** Month index (0–11) selected when the screen opens. */
  defaultMonth: number;
  /** The current financial month (for the year switcher's upper bound). */
  nowKey: MonthKey;
  /** The first month with a transaction of this category, or null. */
  firstKey: MonthKey | null;
}

export interface YearInput {
  txns: Transaction[];
  category: CategoryInfo;
  year: number;
  startDay: number;
  now: Date;
  budget?: Budget | null;
  /**
   * occurred_at of the category's FIRST main-figure transaction, when `txns`
   * is only a window of its history. Omit to derive it from `txns`.
   */
  firstAt?: string | null;
}

/** First month holding a main-figure row (across ALL history). */
function firstMonth(rows: Transaction[], startDay: number): MonthKey | null {
  let first: MonthKey | null = null;
  for (const t of rows) {
    const k = keyOf(t, startDay);
    if (!first || monthDiff(k, first) > 0) first = k;
  }
  return first;
}

export function computeYearView({ txns, category, year, startDay, now, budget, firstAt }: YearInput): YearView {
  const mode = categoryMode(category);
  const rows = mainRows(txns, category);
  const b = effectiveBudget(category, budget);
  const nowKey = currentMonthKey(now, startDay);
  const given = firstFrom(firstAt, startDay);
  const firstKey = given !== undefined ? given : firstMonth(rows, startDay);

  const cents = new Array<number>(12).fill(0);
  const counts = new Array<number>(12).fill(0);
  for (const t of rows) {
    const k = keyOf(t, startDay);
    if (k.year !== year) continue;
    cents[k.month] += toCents(t.amount);
    counts[k.month] += 1;
  }

  const statusOf = (key: MonthKey): PeriodStatus => {
    const d = monthDiff(nowKey, key);
    return d < 0 ? 'past' : d === 0 ? 'current' : 'future';
  };

  // Future months stay empty (a future-dated row shows once its month arrives).
  const statuses = cents.map((_, m) => statusOf({ year, month: m }));
  for (let m = 0; m < 12; m++) {
    if (statuses[m] === 'future') {
      cents[m] = 0;
      counts[m] = 0;
    }
  }
  const maxC = Math.max(0, ...cents);

  const months: MonthTile[] = cents.map((c, m) => {
    const status = statuses[m];
    const mb = budgetForMonth(b, { year, month: m }, startDay);
    return {
      key: { year, month: m },
      total: fromCents(c),
      count: counts[m],
      status,
      intensity: maxC > 0 ? c / maxC : 0,
      budget: mb && status !== 'future' ? computeProgress(mb, fromCents(c)) : null,
    };
  });

  const totalC = cents.reduce((s, c) => s + c, 0);

  const complete = months.filter(
    (t) => t.status === 'past' && firstKey !== null && monthDiff(firstKey, t.key) >= 0,
  );
  const completeC = complete.reduce((s, t) => s + toCents(t.total), 0);
  const avgPerMonth = complete.length > 0 ? fromCents(Math.round(completeC / complete.length)) : null;

  let highest: MonthTile | null = null;
  for (const t of months) {
    if (t.status === 'future' || t.total <= 0) continue;
    if (!highest || toCents(t.total) > toCents(highest.total)) highest = t;
  }
  let lowest: MonthTile | null = null;
  for (const t of complete) {
    if (!lowest || toCents(t.total) < toCents(lowest.total)) lowest = t;
  }

  const overBudgetMonths = b ? months.filter((t) => t.budget?.tone === 'over').length : null;
  const budgetMonths = months.filter((t) => t.budget !== null).length;

  let defaultMonth: number;
  if (year === nowKey.year) defaultMonth = nowKey.month;
  else if (highest) defaultMonth = highest.key.month;
  else {
    const lastOpen = [...months].reverse().find((t) => t.status !== 'future');
    defaultMonth = lastOpen ? lastOpen.key.month : 0;
  }

  return {
    year,
    mode,
    months,
    total: fromCents(totalC),
    avgPerMonth,
    completeMonths: complete.length,
    highest,
    lowest,
    overBudgetMonths,
    budgetMonths,
    budgetAmount: b ? b.amount : null,
    defaultMonth,
    nowKey,
    firstKey,
  };
}

// ---------------------------------------------------------------------------
// The selected month's card (Screen 1) — also the summary of Screen 2.
// ---------------------------------------------------------------------------

export type ChangeVsPrev =
  /** Both months are zero. */
  | { kind: 'none' }
  /** Previous month was zero, this one isn't — no percentage to show. */
  | { kind: 'new' }
  | { kind: 'same' }
  | { kind: 'more' | 'less'; pct: number };

export interface MonthDetail {
  key: MonthKey;
  /**
   * For the current, unfinished month: how many days of it have passed
   * (today included). The comparison then uses the SAME number of days at
   * the start of the previous month. null for a complete month.
   */
  partialDays: number | null;
  total: number;
  count: number;
  /** total / count; 0 without payments. */
  avgPayment: number;
  prevKey: MonthKey;
  /** Previous month's total (only its first `partialDays` days when set). */
  prevTotal: number;
  change: ChangeVsPrev;
  budget: BudgetProgress | null;
  /** Amount above the cap (0 when under or exactly at it); only with a budget. */
  overBy: number;
  where: WhereItem[];
  /** Only for "Don't count in totals" categories. */
  notCounted: NotCountedExtras | null;
}

export interface MonthInput {
  txns: Transaction[];
  category: CategoryInfo;
  key: MonthKey;
  startDay: number;
  budget?: Budget | null;
  whereLimit?: number;
  /** Today; makes the current month compare like-for-like (see partialDays). */
  now?: Date;
}

/** Whole local calendar days from `a`'s date to `b`'s date. */
function dayDiff(a: Date, b: Date): number {
  const ua = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const ub = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((ub - ua) / 86_400_000);
}

function monthRows(rows: Transaction[], key: MonthKey, startDay: number): Transaction[] {
  return rows.filter((t) => {
    const k = keyOf(t, startDay);
    return k.year === key.year && k.month === key.month;
  });
}

export function computeMonthDetail({
  txns,
  category,
  key,
  startDay,
  budget,
  whereLimit = 3,
  now,
}: MonthInput): MonthDetail {
  const mode = categoryMode(category);
  const rows = mainRows(txns, category);
  const inMonth = monthRows(rows, key, startDay);
  const prevKey = addMonth(key, -1);
  let prevRows = monthRows(rows, prevKey, startDay);

  // The current month so far vs the same number of days of the previous one.
  let partialDays: number | null = null;
  if (now) {
    const nowKey = currentMonthKey(now, startDay);
    if (nowKey.year === key.year && nowKey.month === key.month) {
      partialDays = dayDiff(new Date(monthRange(key, startDay).from), now) + 1;
      const ps = new Date(monthRange(prevKey, startDay).from);
      const cutoff = Math.min(
        new Date(ps.getFullYear(), ps.getMonth(), ps.getDate() + partialDays).getTime(),
        Date.parse(monthRange(prevKey, startDay).to),
      );
      prevRows = prevRows.filter((t) => Date.parse(t.occurred_at) < cutoff);
    }
  }

  const curC = inMonth.reduce((s, t) => s + toCents(t.amount), 0);
  const prevC = prevRows.reduce((s, t) => s + toCents(t.amount), 0);

  let change: ChangeVsPrev;
  if (prevC === 0) change = curC === 0 ? { kind: 'none' } : { kind: 'new' };
  else if (curC === prevC) change = { kind: 'same' };
  else
    change = {
      kind: curC > prevC ? 'more' : 'less',
      pct: Math.round((Math.abs(curC - prevC) * 100) / prevC),
    };

  const b = budgetForMonth(effectiveBudget(category, budget), key, startDay);
  const progress = b ? computeProgress(b, fromCents(curC)) : null;
  const overBy = b ? fromCents(Math.max(0, curC - toCents(b.amount))) : 0;

  return {
    key,
    partialDays,
    total: fromCents(curC),
    count: inMonth.length,
    avgPayment: inMonth.length > 0 ? fromCents(Math.round(curC / inMonth.length)) : 0,
    prevKey,
    prevTotal: fromCents(prevC),
    change,
    budget: progress,
    overBy,
    where: whereItWent(inMonth, whereLimit),
    notCounted: mode === 'notCounted' ? notCountedExtras(txns, category, key, startDay) : null,
  };
}

// ---------------------------------------------------------------------------
// Screen 2 — one month as a day calendar.
// ---------------------------------------------------------------------------

/**
 * Week starts on SATURDAY (the Egypt convention the budgets' weekly cycle
 * already uses — src/features/budgets/cycles.ts), in both languages.
 */
export const WEEK_START_DAY = 6; // JS getDay(): 0 = Sunday … 6 = Saturday

export interface DayCell {
  /** Local "YYYY-MM-DD". */
  dateKey: string;
  /** Day of the month (1–31). */
  day: number;
  /** Calendar month (0–11) the day falls in (differs inside a custom month). */
  month: number;
  total: number;
  count: number;
  status: PeriodStatus;
  intensity: number;
  /** The day's main-figure rows, newest first. */
  txns: Transaction[];
}

export interface MonthDays {
  key: MonthKey;
  /** Days of the financial month, in order. */
  days: DayCell[];
  /** Empty cells before the first day in a week that starts on Saturday. */
  leadingBlanks: number;
  total: number;
  count: number;
  avgPayment: number;
  /** Days with an amount. */
  activeDays: number;
  dayCount: number;
  /** Elapsed (non-future) days with nothing. */
  zeroDays: number;
  biggestDay: DayCell | null;
  where: WhereItem[];
  /** Today if inside this month, else the biggest day, else the first day. */
  defaultDay: string;
  status: PeriodStatus;
  notCounted: NotCountedExtras | null;
}

export interface DaysInput {
  txns: Transaction[];
  category: CategoryInfo;
  key: MonthKey;
  startDay: number;
  now: Date;
  whereLimit?: number;
}

export function computeMonthDays({
  txns,
  category,
  key,
  startDay,
  now,
  whereLimit = 5,
}: DaysInput): MonthDays {
  const mode = categoryMode(category);
  const range = monthRange(key, startDay);
  const fromT = Date.parse(range.from);
  const toT = Date.parse(range.to);
  const rows = mainRows(txns, category).filter((t) => {
    const x = Date.parse(t.occurred_at);
    return x >= fromT && x < toT;
  });

  const byDay = new Map<string, Transaction[]>();
  for (const t of rows) {
    const k = localDayKey(t.occurred_at);
    const list = byDay.get(k) ?? [];
    list.push(t);
    byDay.set(k, list);
  }

  const todayKey = localDayKey(now);
  const start = new Date(range.from);
  const days: DayCell[] = [];
  // Step local calendar days (DST-safe: constructed, never +24h).
  for (
    let d = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    d.getTime() < toT;
    d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)
  ) {
    const dateKey = localDayKey(d);
    const list = (byDay.get(dateKey) ?? []).sort(
      (a, b) => Date.parse(b.occurred_at) - Date.parse(a.occurred_at),
    );
    const c = list.reduce((s, t) => s + toCents(t.amount), 0);
    days.push({
      dateKey,
      day: d.getDate(),
      month: d.getMonth(),
      total: fromCents(c),
      count: list.length,
      status: dateKey < todayKey ? 'past' : dateKey === todayKey ? 'current' : 'future',
      intensity: 0,
      txns: list,
    });
  }

  const maxC = Math.max(0, ...days.map((d) => toCents(d.total)));
  for (const d of days) d.intensity = maxC > 0 ? toCents(d.total) / maxC : 0;

  const totalC = rows.reduce((s, t) => s + toCents(t.amount), 0);
  let biggestDay: DayCell | null = null;
  for (const d of days) {
    if (d.total > 0 && (!biggestDay || toCents(d.total) > toCents(biggestDay.total))) biggestDay = d;
  }

  const nowKey = currentMonthKey(now, startDay);
  const diff = monthDiff(nowKey, key);
  const status: PeriodStatus = diff < 0 ? 'past' : diff === 0 ? 'current' : 'future';

  const hasToday = days.some((d) => d.dateKey === todayKey);
  const firstDow = days.length > 0 ? new Date(start.getFullYear(), start.getMonth(), start.getDate()).getDay() : WEEK_START_DAY;

  return {
    key,
    days,
    leadingBlanks: (firstDow - WEEK_START_DAY + 7) % 7,
    total: fromCents(totalC),
    count: rows.length,
    avgPayment: rows.length > 0 ? fromCents(Math.round(totalC / rows.length)) : 0,
    activeDays: days.filter((d) => d.total > 0).length,
    dayCount: days.length,
    zeroDays: days.filter((d) => d.status !== 'future' && d.total === 0).length,
    biggestDay,
    where: whereItWent(rows, whereLimit),
    defaultDay: hasToday ? todayKey : biggestDay ? biggestDay.dateKey : days[0]?.dateKey ?? todayKey,
    status,
    notCounted: mode === 'notCounted' ? notCountedExtras(txns, category, key, startDay) : null,
  };
}

// ---------------------------------------------------------------------------
// Small helpers the screens share.
// ---------------------------------------------------------------------------

/** "YYYY-MM" (1-based month) ↔ MonthKey, for the Screen 2 route param. */
export function monthParam(key: MonthKey): string {
  return `${key.year}-${String(key.month + 1).padStart(2, '0')}`;
}

export function parseMonthParam(s: string | undefined | null): MonthKey | null {
  const m = /^(\d{4})-(\d{2})$/.exec(s ?? '');
  if (!m) return null;
  const month = Number(m[2]) - 1;
  if (month < 0 || month > 11) return null;
  return { year: Number(m[1]), month };
}

/**
 * Heat-map fill opacity for a 0..1 strength: 0 → none (neutral cell), else a
 * floor so the smallest amount is still visible, up to a strong tint.
 */
export function heatAlpha(intensity: number): number {
  if (!(intensity > 0)) return 0;
  return 0.14 + 0.66 * Math.min(1, intensity);
}

/** "#RRGGBB" + alpha → "rgba(r,g,b,a)". */
export function withAlpha(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.substring(0, 2), 16);
  const g = parseInt(clean.substring(2, 4), 16);
  const b = parseInt(clean.substring(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}
