/**
 * "Don't count in totals" — a custom category flagged `exclude_from_totals`
 * keeps its transactions in every LIST but out of every TOTAL. These tests try
 * to break that rule at each aggregation point, and pin that unflagged
 * categories behave exactly as before.
 */
import { summarize, notCountedTotals } from '../../dashboard/summary';
import { monthlyBuckets } from '../../stats/statsRanges';
import { computeStats } from '../../stats/statsCompute';
import { buildWidgetSnapshot } from '../../widget/snapshot';
import {
  setCustomCategories,
  clearCustomCategories,
  countsInTotals,
  excludedFromTotalsSlugs,
} from '../../../lib/categories';
import { pickerCategories, uniqueBySlug } from '../hiddenCategories';
import type { Category, Transaction } from '../../../types';

const INVEST_OUT = 'c_invest_out';
const INVEST_BACK = 'c_invest_back';
const CAFE = 'c_cafe'; // a custom category that is NOT flagged

function cat(slug: string, kind: Category['kind'], exclude: boolean): Category {
  return {
    slug,
    name_en: slug,
    name_ar: slug,
    kind,
    icon: 'cash',
    color: '#123456',
    sort_order: 1000,
    user_id: 'u1',
    exclude_from_totals: exclude,
  };
}

function tx(over: Partial<Transaction>): Transaction {
  return {
    id: over.id ?? 'id',
    user_id: 'u1',
    type: over.type ?? 'expense',
    amount: over.amount ?? 0,
    currency: 'EGP',
    category_slug: over.category_slug ?? 'food',
    note: null,
    raw_text: null,
    source: 'text',
    status: over.status ?? 'confirmed',
    confidence: null,
    account_id: null,
    is_internal_transfer: over.is_internal_transfer,
    is_recognized_gain: over.is_recognized_gain,
    occurred_at: over.occurred_at ?? '2026-06-07T08:00:00.000Z',
    created_at: over.created_at ?? '2026-06-07T08:00:00.000Z',
  };
}

const NOW = new Date('2026-06-07T12:00:00.000Z');

const TXNS: Transaction[] = [
  tx({ id: 'food', category_slug: 'food', amount: 300 }),
  tx({ id: 'cafe', category_slug: CAFE, amount: 50 }),
  tx({ id: 'inv-out', category_slug: INVEST_OUT, amount: 100_000 }),
  tx({ id: 'salary', type: 'income', category_slug: 'salary', amount: 5_000 }),
  tx({ id: 'inv-back', type: 'income', category_slug: INVEST_BACK, amount: 120_000 }),
];

beforeEach(() => {
  setCustomCategories([
    cat(INVEST_OUT, 'expense', true),
    cat(INVEST_BACK, 'income', true),
    cat(CAFE, 'expense', false),
  ]);
});
afterEach(() => clearCustomCategories());

describe('countsInTotals', () => {
  it('rejects flagged categories and internal transfers, accepts everything else', () => {
    expect(countsInTotals(tx({ category_slug: INVEST_OUT }))).toBe(false);
    expect(countsInTotals(tx({ category_slug: 'food', is_internal_transfer: true }))).toBe(false);
    expect(countsInTotals(tx({ category_slug: 'food' }))).toBe(true);
    expect(countsInTotals(tx({ category_slug: CAFE }))).toBe(true);
  });

  it('follows the registry: un-flagging a category puts it back into totals', () => {
    expect(excludedFromTotalsSlugs().has(INVEST_OUT)).toBe(true);
    setCustomCategories([cat(INVEST_OUT, 'expense', false)]);
    expect(excludedFromTotalsSlugs().has(INVEST_OUT)).toBe(false);
    expect(countsInTotals(tx({ category_slug: INVEST_OUT }))).toBe(true);
  });

  it('an explicit excluded set overrides the registry', () => {
    expect(countsInTotals(tx({ category_slug: 'food' }), new Set(['food']))).toBe(false);
  });
});

describe('pickers', () => {
  it('a flagged category is pickable for BOTH expenses and income (so a return can be recorded)', () => {
    const expense = pickerCategories('expense').map((c) => c.slug);
    const income = pickerCategories('income').map((c) => c.slug);
    expect(expense).toEqual(expect.arrayContaining([INVEST_OUT, INVEST_BACK]));
    expect(income).toEqual(expect.arrayContaining([INVEST_OUT, INVEST_BACK]));
    // Unflagged custom categories stay in their own kind only.
    expect(expense).toContain(CAFE);
    expect(income).not.toContain(CAFE);
  });

  it('a merged expense+income list has no duplicate slugs', () => {
    const merged = uniqueBySlug([...pickerCategories('expense'), ...pickerCategories('income')]);
    expect(new Set(merged.map((c) => c.slug)).size).toBe(merged.length);
  });
});

describe('dashboard summary', () => {
  it('leaves a flagged expense out of the spent total and the donut breakdown', () => {
    const s = summarize(TXNS);
    expect(s.expense).toBe(350); // food 300 + cafe 50 — NOT the 100k
    expect(s.expenseByCategory.map((r) => r.slug)).toEqual(['food', CAFE]);
    expect(s.expenseByCategory.reduce((a, r) => a + r.total, 0)).toBe(s.expense);
  });

  it('leaves flagged income out of the income total and breakdown', () => {
    const s = summarize(TXNS);
    expect(s.income).toBe(5_000);
    expect(s.incomeByCategory).toEqual([{ slug: 'salary', total: 5_000 }]);
    expect(s.net).toBe(5_000 - 350);
  });

  it('unflagged categories are unchanged (flag removed → same as plain summary)', () => {
    clearCustomCategories();
    const s = summarize(TXNS);
    expect(s.expense).toBe(100_350);
    expect(s.income).toBe(125_000);
  });
});

describe('Include not-counted switch (raw totals)', () => {
  it('ON (empty exclusion set) equals the pre-feature totals exactly', () => {
    const on = summarize(TXNS, undefined, new Set());
    clearCustomCategories(); // no flags = how the app behaved before the feature
    expect(on).toEqual(summarize(TXNS));
    expect(on.expense).toBe(100_350);
    expect(on.income).toBe(125_000);
  });

  it('OFF (default) equals the new rules', () => {
    const off = summarize(TXNS);
    expect(off.expense).toBe(350);
    expect(off.income).toBe(5_000);
  });
});

describe('notCountedTotals', () => {
  it('reports the month out (expenses) and back (income) for flagged categories', () => {
    expect(notCountedTotals(TXNS)).toEqual({ out: 100_000, back: 120_000, gain: 0, invested: 0, toPay: 0 });
  });

  it('carries the month gain and what is still invested', () => {
    const gains = [tx({ id: 'g:gain', type: 'income', category_slug: INVEST_BACK, amount: 20_000, is_recognized_gain: true })];
    expect(notCountedTotals(TXNS, { gains, invested: 5_000 })).toEqual({
      out: 100_000,
      back: 120_000,
      gain: 20_000,
      invested: 5_000,
      toPay: 0,
    });
  });

  it('is null when the month has no flagged transactions', () => {
    const plain = TXNS.filter((t) => t.category_slug !== INVEST_OUT && t.category_slug !== INVEST_BACK);
    expect(notCountedTotals(plain)).toBeNull();
    expect(notCountedTotals([])).toBeNull();
  });

  it('ignores pending rows and internal transfers', () => {
    expect(
      notCountedTotals([
        tx({ category_slug: INVEST_OUT, amount: 10, status: 'pending' }),
        tx({ category_slug: INVEST_OUT, amount: 20, is_internal_transfer: true }),
      ]),
    ).toBeNull();
  });

  it('counts only one side when only one side happened', () => {
    expect(notCountedTotals([tx({ category_slug: INVEST_OUT, amount: 7 })])).toEqual({
      out: 7,
      back: 0,
      gain: 0,
      invested: 0,
      toPay: 0,
    });
  });
});

describe('statistics', () => {
  it('monthlyBuckets excludes flagged categories (expense and income)', () => {
    expect(monthlyBuckets(TXNS, 1, 'expense').map((b) => b.total)).toEqual([350]);
    expect(monthlyBuckets(TXNS, 1, 'income').map((b) => b.total)).toEqual([5_000]);
  });

  it('monthlyBuckets focused on a flagged category is empty', () => {
    expect(monthlyBuckets(TXNS, 1, 'expense', 12, INVEST_OUT)).toEqual([]);
  });

  it('computeStats excludes flagged categories from total, count, biggest and category list', () => {
    const s = computeStats(TXNS, 'expense', 1);
    expect(s.total).toBe(350);
    expect(s.count).toBe(2);
    expect(s.biggest?.slug).toBe('food');
    expect(s.categoryCount).toBe(2);
    expect(computeStats(TXNS, 'income', 1).total).toBe(5_000);
  });
});

describe('widget snapshot', () => {
  it('excludes a flagged expense from spent, today and the top categories', () => {
    const snap = buildWidgetSnapshot({
      summary: summarize(TXNS),
      transactions: TXNS,
      locale: 'en',
      now: NOW,
    });
    expect(snap.spent).toBe('E£ 350');
    expect(snap.today).toBe('E£ 350');
    expect(snap.categories).toHaveLength(2);
  });
});
