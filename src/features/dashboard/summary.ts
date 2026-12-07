import type { Transaction } from '../../types';
import { countsInTotals, excludedFromTotalsSlugs } from '../../lib/categories';
import { isLoanMoney } from '../../lib/loanMoney';

export interface CategoryTotal {
  slug: string;
  total: number;
}

export interface Summary {
  income: number;
  expense: number;
  net: number;
  /** Expense rows grouped by category, sorted descending by total. */
  expenseByCategory: CategoryTotal[];
  /** Income rows grouped by category, sorted descending by total. */
  incomeByCategory: CategoryTotal[];
}

/**
 * Pure aggregator over a list of transactions.
 * - Only `status === 'confirmed'` rows are counted (Phase-1 never writes 'pending',
 *   but SMS Phase-2 will, so we filter defensively here).
 * - `income` / `expense` are summed by `type`.
 * - `net = income - expense`.
 * - The breakdown is split by `type` (`expenseByCategory` / `incomeByCategory`)
 *   so the dashboard can show one or the other — never a mix — and each ring's
 *   slices sum to its own total. Both are sorted descending by total.
 * - `excluded` = "Don't count in totals" slugs (default: the live registry).
 *   Pass an empty set for RAW totals (the dashboard's "Include not-counted"
 *   switch) — then feed it no synthetic gain rows, or gain is double-counted.
 */
export function summarize(
  txns: Transaction[],
  hidden?: Set<string>,
  excluded?: ReadonlySet<string>,
): Summary {
  let income = 0;
  let expense = 0;
  const expenseTotals = new Map<string, number>();
  const incomeTotals = new Map<string, number>();

  for (const tx of txns) {
    if (tx.status !== 'confirmed') continue;
    // Internal transfers and "Don't count in totals" categories are money
    // moved, not spent/earned (they still show in the lists).
    if (!countsInTotals(tx, excluded)) continue;
    // Categories hidden from home are excluded from totals + breakdown, so the
    // donut slices still sum to the hero figure.
    if (hidden?.has(tx.category_slug)) continue;
    if (tx.type === 'income') {
      income += tx.amount;
      incomeTotals.set(tx.category_slug, (incomeTotals.get(tx.category_slug) ?? 0) + tx.amount);
    } else {
      expense += tx.amount;
      expenseTotals.set(tx.category_slug, (expenseTotals.get(tx.category_slug) ?? 0) + tx.amount);
    }
  }

  const toSorted = (m: Map<string, number>): CategoryTotal[] =>
    Array.from(m, ([slug, total]) => ({ slug, total })).sort((a, b) => b.total - a.total);

  return {
    income,
    expense,
    net: income - expense,
    expenseByCategory: toSorted(expenseTotals),
    incomeByCategory: toSorted(incomeTotals),
  };
}

/** The month's money in "Don't count in totals" categories, shown apart. */
export interface NotCounted {
  /** Confirmed expenses in flagged categories this month. */
  out: number;
  /** Confirmed income in flagged categories this month. */
  back: number;
  /** Gain recognised this month (the part of "back" above what was paid in). */
  gain: number;
  /** Still invested across flagged categories at the end of the month. */
  invested: number;
  /**
   * Still to pay at the end of the month: received ahead of payments in
   * categories with "Count profit as income" off (e.g. a gameya payout).
   * Kept apart from `invested`, never netted against it.
   */
  toPay: number;
}

export interface NotCountedOptions {
  /** Categories hidden from Home — skipped, matching summarize(). */
  hidden?: Set<string>;
  excluded?: ReadonlySet<string>;
  /** This month's synthetic gain rows (gainTransactions(history, month)). */
  gains?: Transaction[];
  /** Still invested as of the month's end (balancesAsOf(history, to).invested). */
  invested?: number;
  /** Still to pay as of the month's end (balancesAsOf(history, to).toPay). */
  toPay?: number;
}

const cents = (n: number): number => Math.round(n * 100);

/**
 * Sum the month's CONFIRMED rows that summarize() leaves out because their
 * category is flagged "Don't count in totals" (internal transfers are a
 * different thing and are not included), plus the gain recognised this month
 * and what is still invested. Null when the month has no flagged rows, so the
 * dashboard renders its "Not counted" line only when it has something to say.
 */
export function notCountedTotals(
  txns: Transaction[],
  opts: NotCountedOptions = {},
): NotCounted | null {
  const excluded = opts.excluded ?? excludedFromTotalsSlugs();
  const hidden = opts.hidden;
  if (excluded.size === 0) return null;
  let outC = 0;
  let backC = 0;
  let any = false;
  for (const tx of txns) {
    if (tx.status !== 'confirmed' || tx.is_internal_transfer || tx.is_recognized_gain) continue;
    // Loan money never shows as "not counted" either (it is its own thing).
    if (isLoanMoney(tx)) continue;
    if (!excluded.has(tx.category_slug)) continue;
    if (hidden?.has(tx.category_slug)) continue;
    any = true;
    if (tx.type === 'income') backC += cents(tx.amount);
    else outC += cents(tx.amount);
  }
  if (!any) return null;
  let gainC = 0;
  for (const g of opts.gains ?? []) {
    if (hidden?.has(g.category_slug)) continue;
    gainC += cents(g.amount);
  }
  return {
    out: outC / 100,
    back: backC / 100,
    gain: gainC / 100,
    invested: Math.max(0, opts.invested ?? 0),
    toPay: Math.max(0, opts.toPay ?? 0),
  };
}
