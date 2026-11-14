/**
 * Gain recognition for "Don't count in totals" categories — the ONE place the
 * rule lives. Every screen that shows income feeds its flagged-category
 * history through here.
 *
 * Money in a flagged category is moved, not spent or earned (e.g. invest 100k,
 * get 120k back). Its outflows never count as spending and its inflows never
 * count as income — EXCEPT the part that comes back on top of what was paid
 * in, which is real gain and counts as income.
 *
 * Per flagged category, over its CONFIRMED rows in chronological order
 * (occurred_at, then created_at as tiebreak), in integer cents:
 *   - cumulative out (expenses) and cumulative back (income) are tracked;
 *   - `recognised` is a high-water mark of gain already counted;
 *   - when (back − out) exceeds `recognised`, the excess is NEW gain, counted
 *     as income on the date of the transaction that pushed it over;
 *   - still invested = out − back + recognised (never negative). A return
 *     below what was paid in is never a loss — the shortfall stays invested,
 *     since we cannot know the investment is finished.
 *
 * Example: out 100k → invested 100k. back 120k → +20k gain. out 120k
 * (reinvest) → invested 120k, gain unchanged. back 130k → +10k more gain.
 */
import { excludedFromTotalsSlugs } from '../../lib/categories';
import type { Transaction } from '../../types';

export interface GainRecognition {
  /** Transaction id → gain (in currency units) that this row recognised. */
  gainsByTxnId: Map<string, number>;
  /** Flagged category slug → amount still invested after the last row. */
  investedBySlug: Map<string, number>;
}

const toCents = (amount: number): number => Math.round(amount * 100);

function time(iso: string): number {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? 0 : t;
}

function chronological(a: Transaction, b: Transaction): number {
  return time(a.occurred_at) - time(b.occurred_at) || time(a.created_at) - time(b.created_at);
}

/** Apply the gain rule to `txns` (any mix; only flagged, confirmed rows are used). */
export function recognizeGains(
  txns: Transaction[],
  excluded: ReadonlySet<string> = excludedFromTotalsSlugs(),
): GainRecognition {
  const gainsByTxnId = new Map<string, number>();
  const investedBySlug = new Map<string, number>();
  if (excluded.size === 0) return { gainsByTxnId, investedBySlug };

  const bySlug = new Map<string, Transaction[]>();
  for (const t of txns) {
    if (t.status !== 'confirmed' || t.is_internal_transfer || t.is_recognized_gain) continue;
    if (!excluded.has(t.category_slug)) continue;
    const list = bySlug.get(t.category_slug) ?? [];
    list.push(t);
    bySlug.set(t.category_slug, list);
  }

  for (const [slug, rows] of bySlug) {
    rows.sort(chronological);
    let outC = 0;
    let backC = 0;
    let recognisedC = 0;
    for (const t of rows) {
      if (t.type === 'income') backC += toCents(t.amount);
      else outC += toCents(t.amount);
      const aheadC = backC - outC;
      if (aheadC > recognisedC) {
        gainsByTxnId.set(t.id, (aheadC - recognisedC) / 100);
        recognisedC = aheadC;
      }
    }
    investedBySlug.set(slug, Math.max(0, outC - backC + recognisedC) / 100);
  }
  return { gainsByTxnId, investedBySlug };
}

export interface Period {
  /** Inclusive lower bound on occurred_at (ISO). */
  from?: string;
  /** Exclusive upper bound on occurred_at (ISO). */
  to?: string;
}

function inPeriod(iso: string, p: Period): boolean {
  const t = time(iso);
  if (p.from && t < time(p.from)) return false;
  if (p.to && t >= time(p.to)) return false;
  return true;
}

/**
 * Synthetic INCOME rows for the gains recognised inside `period`, attributed to
 * the flagged category on the date of the row that produced them. Feed them to
 * the aggregators (summarize, monthlyBuckets, computeStats) alongside the
 * period's real rows — never to a list. `history` must hold the flagged
 * categories' FULL confirmed history (gain depends on everything before).
 */
export function gainTransactions(
  history: Transaction[],
  period: Period = {},
  excluded: ReadonlySet<string> = excludedFromTotalsSlugs(),
): Transaction[] {
  const { gainsByTxnId } = recognizeGains(history, excluded);
  if (gainsByTxnId.size === 0) return [];
  const out: Transaction[] = [];
  for (const t of history) {
    const gain = gainsByTxnId.get(t.id);
    if (gain === undefined || !inPeriod(t.occurred_at, period)) continue;
    out.push({
      ...t,
      id: `${t.id}:gain`,
      type: 'income',
      amount: gain,
      is_internal_transfer: false,
      is_recognized_gain: true,
    });
  }
  return out;
}

/** Total still invested across flagged categories as of `before` (exclusive). */
export function investedAsOf(
  history: Transaction[],
  before?: string,
  excluded: ReadonlySet<string> = excludedFromTotalsSlugs(),
): number {
  const rows = before ? history.filter((t) => inPeriod(t.occurred_at, { to: before })) : history;
  let cents = 0;
  for (const v of recognizeGains(rows, excluded).investedBySlug.values()) cents += toCents(v);
  return cents / 100;
}
