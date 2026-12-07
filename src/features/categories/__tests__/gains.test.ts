/**
 * Gain recognition on "Don't count in totals" categories: only the part of the
 * returns ABOVE what was paid in counts as income, once, on the date of the
 * transaction that pushed it over. Returns below principal are never a loss.
 */
import { recognizeGains, gainTransactions, investedAsOf } from '../gains';
import { summarize, notCountedTotals } from '../../dashboard/summary';
import { monthlyBuckets } from '../../stats/statsRanges';
import { computeStats } from '../../stats/statsCompute';
import { setCustomCategories, clearCustomCategories } from '../../../lib/categories';
import type { Category, Transaction, TxnType } from '../../../types';

const INV = 'c_invest';
const PLAIN = 'c_side_gig'; // custom, NOT flagged

function cat(slug: string, exclude: boolean): Category {
  return {
    slug, name_en: slug, name_ar: slug, kind: 'expense', icon: 'cash', color: '#123456',
    sort_order: 1000, user_id: 'u1', exclude_from_totals: exclude,
  };
}

let seq = 0;
function tx(type: TxnType, amount: number, occurred_at: string, over: Partial<Transaction> = {}): Transaction {
  seq += 1;
  return {
    id: over.id ?? `t${seq}`,
    user_id: 'u1',
    type,
    amount,
    currency: 'EGP',
    category_slug: over.category_slug ?? INV,
    note: null,
    raw_text: null,
    source: 'text',
    status: over.status ?? 'confirmed',
    confidence: null,
    account_id: null,
    occurred_at,
    created_at: over.created_at ?? occurred_at,
  };
}

beforeEach(() => setCustomCategories([cat(INV, true), cat(PLAIN, false)]));
afterEach(() => clearCustomCategories());

const gainsOf = (txns: Transaction[]) => Object.fromEntries(recognizeGains(txns).gainsByTxnId);

describe('recognizeGains', () => {
  it('Oct/Nov example: 100k out, 120k back → 20k gain on Nov 1; reinvest 120k; 130k back → 10k more', () => {
    const rows = [
      tx('expense', 100_000, '2026-10-01T09:00:00Z', { id: 'oct1-out' }),
      tx('income', 120_000, '2026-11-01T09:00:00Z', { id: 'nov1-back' }),
      tx('expense', 120_000, '2026-11-02T09:00:00Z', { id: 'nov2-out' }),
      tx('income', 130_000, '2026-12-15T09:00:00Z', { id: 'dec-back' }),
    ];
    expect(gainsOf(rows.slice(0, 1))).toEqual({});
    expect(recognizeGains(rows.slice(0, 1)).investedBySlug.get(INV)).toBe(100_000);

    expect(gainsOf(rows.slice(0, 2))).toEqual({ 'nov1-back': 20_000 });
    expect(recognizeGains(rows.slice(0, 2)).investedBySlug.get(INV)).toBe(0);

    expect(gainsOf(rows.slice(0, 3))).toEqual({ 'nov1-back': 20_000 });
    expect(recognizeGains(rows.slice(0, 3)).investedBySlug.get(INV)).toBe(120_000);

    expect(gainsOf(rows)).toEqual({ 'nov1-back': 20_000, 'dec-back': 10_000 });
    expect(recognizeGains(rows).investedBySlug.get(INV)).toBe(0);
  });

  it('is order-independent on input: sorts by occurred_at, then created_at', () => {
    const rows = [
      tx('income', 120_000, '2026-11-01T09:00:00Z', { id: 'back' }),
      tx('expense', 100_000, '2026-10-01T09:00:00Z', { id: 'out' }),
    ];
    expect(gainsOf(rows)).toEqual({ back: 20_000 });
  });

  it('same-day reinvest: back then out on the same day (created_at tiebreak) keeps the gain and re-invests', () => {
    const day = '2026-11-01T00:00:00Z';
    const rows = [
      tx('expense', 100_000, '2026-10-01T09:00:00Z', { id: 'out1' }),
      tx('expense', 120_000, day, { id: 'reinvest', created_at: '2026-11-01T10:05:00Z' }),
      tx('income', 120_000, day, { id: 'back', created_at: '2026-11-01T10:00:00Z' }),
    ];
    // back (10:00) is processed before reinvest (10:05): +20k gain, then 120k invested.
    expect(gainsOf(rows)).toEqual({ back: 20_000 });
    expect(recognizeGains(rows).investedBySlug.get(INV)).toBe(120_000);
  });

  it('same-day reinvest recorded BEFORE the return: no gain yet (still under water)', () => {
    const day = '2026-11-01T00:00:00Z';
    const rows = [
      tx('expense', 100_000, '2026-10-01T09:00:00Z', { id: 'out1' }),
      tx('expense', 120_000, day, { id: 'reinvest', created_at: '2026-11-01T10:00:00Z' }),
      tx('income', 120_000, day, { id: 'back', created_at: '2026-11-01T10:05:00Z' }),
    ];
    expect(gainsOf(rows)).toEqual({});
    expect(recognizeGains(rows).investedBySlug.get(INV)).toBe(100_000);
  });

  it('two partial returns: 100k out, 60k back, 60k back → second recognises 20k', () => {
    const rows = [
      tx('expense', 100_000, '2026-10-01T09:00:00Z', { id: 'out' }),
      tx('income', 60_000, '2026-10-10T09:00:00Z', { id: 'p1' }),
      tx('income', 60_000, '2026-10-20T09:00:00Z', { id: 'p2' }),
    ];
    expect(gainsOf(rows)).toEqual({ p2: 20_000 });
    expect(recognizeGains(rows.slice(0, 2)).investedBySlug.get(INV)).toBe(40_000);
    expect(recognizeGains(rows).investedBySlug.get(INV)).toBe(0);
  });

  it('returns below principal: no gain and no loss — the shortfall stays invested', () => {
    const rows = [
      tx('expense', 100_000, '2026-10-01T09:00:00Z'),
      tx('income', 80_000, '2026-11-01T09:00:00Z'),
    ];
    expect(gainsOf(rows)).toEqual({});
    expect(recognizeGains(rows).investedBySlug.get(INV)).toBe(20_000);
    const s = summarize([...rows, ...gainTransactions(rows)]);
    expect(s.income).toBe(0);
    expect(s.expense).toBe(0);
  });

  it('works in integer cents (no float drift)', () => {
    const rows = [
      tx('expense', 0.1, '2026-10-01T09:00:00Z'),
      tx('expense', 0.2, '2026-10-02T09:00:00Z'),
      tx('income', 0.31, '2026-10-03T09:00:00Z', { id: 'b' }),
    ];
    expect(gainsOf(rows)).toEqual({ b: 0.01 });
  });

  it('ignores pending rows and unflagged categories', () => {
    const rows = [
      tx('expense', 100, '2026-10-01T09:00:00Z'),
      tx('income', 500, '2026-10-02T09:00:00Z', { status: 'pending' }),
      tx('income', 500, '2026-10-02T09:00:00Z', { category_slug: PLAIN }),
    ];
    expect(gainsOf(rows)).toEqual({});
  });
});

describe('gain lands in a different month than the payment', () => {
  const history = [
    tx('expense', 100_000, '2026-10-01T09:00:00Z', { id: 'oct-out' }),
    tx('income', 120_000, '2026-11-01T09:00:00Z', { id: 'nov-back' }),
  ];
  const OCT = { from: '2026-10-01T00:00:00Z', to: '2026-11-01T00:00:00Z' };
  const NOV = { from: '2026-11-01T00:00:00Z', to: '2026-12-01T00:00:00Z' };
  const inMonth = (p: { from: string; to: string }) =>
    history.filter((t) => t.occurred_at >= p.from && t.occurred_at < p.to);

  it('October: 100k out is not spending, no gain; 100k still invested', () => {
    const gains = gainTransactions(history, OCT);
    expect(gains).toEqual([]);
    const s = summarize([...inMonth(OCT), ...gains]);
    expect(s.expense).toBe(0);
    expect(s.income).toBe(0);
    expect(notCountedTotals(inMonth(OCT), { gains, invested: investedAsOf(history, OCT.to) })).toEqual({
      out: 100_000, back: 0, gain: 0, invested: 100_000, toPay: 0,
    });
  });

  it('November: only the 20k gain counts as income, attributed to the flagged category', () => {
    const gains = gainTransactions(history, NOV);
    expect(gains).toHaveLength(1);
    expect(gains[0]).toMatchObject({ type: 'income', amount: 20_000, category_slug: INV, is_recognized_gain: true });
    const s = summarize([...inMonth(NOV), ...gains]);
    expect(s.income).toBe(20_000);
    expect(s.incomeByCategory).toEqual([{ slug: INV, total: 20_000 }]);
    expect(s.expense).toBe(0);
    expect(notCountedTotals(inMonth(NOV), { gains, invested: investedAsOf(history, NOV.to) })).toEqual({
      out: 0, back: 120_000, gain: 20_000, invested: 0, toPay: 0,
    });
  });

  it('statistics: gain shows as income in the flagged category; expenses untouched', () => {
    const all = [...history, ...gainTransactions(history)];
    expect(monthlyBuckets(all, 1, 'income').map((b) => b.total)).toEqual([20_000]);
    expect(monthlyBuckets(all, 1, 'expense')).toEqual([]);
    const st = computeStats(all, 'income', 1);
    expect(st.total).toBe(20_000);
    expect(st.highest).toEqual({ slug: INV, total: 20_000 });
    expect(computeStats(all, 'expense', 1).total).toBe(0);
  });
});

describe('unflagged categories are untouched', () => {
  it('a plain custom category counts at face value and produces no gain rows', () => {
    const rows = [
      tx('expense', 100, '2026-10-01T09:00:00Z', { category_slug: PLAIN }),
      tx('income', 300, '2026-10-02T09:00:00Z', { category_slug: PLAIN }),
    ];
    expect(gainTransactions(rows)).toEqual([]);
    const s = summarize(rows);
    expect(s.expense).toBe(100);
    expect(s.income).toBe(300);
    expect(notCountedTotals(rows)).toBeNull();
  });

  it('no flagged categories at all → nothing recognised', () => {
    clearCustomCategories();
    const rows = [tx('expense', 1, '2026-10-01T09:00:00Z'), tx('income', 5, '2026-10-02T09:00:00Z')];
    expect(recognizeGains(rows).gainsByTxnId.size).toBe(0);
    expect(summarize(rows).income).toBe(5);
  });
});
