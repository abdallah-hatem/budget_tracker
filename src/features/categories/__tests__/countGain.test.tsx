/**
 * "Count profit as income" (count_gain) on "Don't count in totals" categories.
 *
 * A savings circle (gameya): pay 5k every month for 10 months, receive the 45k
 * payout in month 5. With count_gain = false nothing is EVER income or spending,
 * and the Not counted card shows the balance both ways: "still to pay" while
 * more has come back than was paid in, "still invested" otherwise.
 * With count_gain = true (the default) the gain rule works exactly as before.
 */
import React from 'react';
import { render, screen, within } from '@testing-library/react-native';
import { recognizeGains, gainTransactions, investedAsOf, balancesAsOf } from '../gains';
import { summarize, notCountedTotals } from '../../dashboard/summary';
import { NotCountedCard } from '../../dashboard/NotCountedCard';
import { setCustomCategories, clearCustomCategories } from '../../../lib/categories';
import type { Category, Transaction, TxnType } from '../../../types';

const GAM = 'c_gameya';
const INV = 'c_invest';

function cat(slug: string, count_gain: boolean | undefined): Category {
  return {
    slug, name_en: slug, name_ar: slug, kind: 'expense', icon: 'cash', color: '#123456',
    sort_order: 1000, user_id: 'u1', exclude_from_totals: true,
    ...(count_gain === undefined ? {} : { count_gain }),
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
    category_slug: over.category_slug ?? GAM,
    note: null,
    raw_text: null,
    source: 'text',
    status: 'confirmed',
    confidence: null,
    account_id: null,
    occurred_at,
    created_at: occurred_at,
  };
}

/** Matches exactly `amount` formatted (so 5,000 does not match 25,000). */
const exact = (amount: string) => new RegExp(`(^|[^\\d,])${amount}(\\.00)?$`);

const pad = (n: number) => String(n).padStart(2, '0');
const monthFrom = (m: number) => `2026-${pad(m)}-01T00:00:00Z`;
const monthTo = (m: number) => (m === 12 ? '2027-01-01T00:00:00Z' : `2026-${pad(m + 1)}-01T00:00:00Z`);
const inMonth = (rows: Transaction[], m: number) =>
  rows.filter((r) => r.occurred_at >= monthFrom(m) && r.occurred_at < monthTo(m));

/** Gameya: 5k on the 5th of Jan..Oct 2026, 45k payout on May 10. */
function gameya(): Transaction[] {
  const rows: Transaction[] = [];
  for (let m = 1; m <= 10; m += 1) {
    rows.push(tx('expense', 5_000, `2026-${pad(m)}-05T09:00:00Z`, { id: `pay-${m}` }));
  }
  rows.push(tx('income', 45_000, '2026-05-10T09:00:00Z', { id: 'payout' }));
  return rows;
}

/** Dashboard-equivalent figures for month m, as useMonthSummary computes them. */
function month(rows: Transaction[], m: number) {
  const gains = gainTransactions(rows, { from: monthFrom(m), to: monthTo(m) });
  const summary = summarize([...inMonth(rows, m), ...gains]);
  const bal = balancesAsOf(rows, monthTo(m));
  const card = notCountedTotals(inMonth(rows, m), { gains, invested: bal.invested, toPay: bal.toPay });
  return { gains, summary, card };
}

afterEach(() => clearCustomCategories());

describe('gameya (count_gain = false)', () => {
  beforeEach(() => setCustomCategories([cat(GAM, false)]));

  it('never recognises any gain, in any month', () => {
    const rows = gameya();
    expect(recognizeGains(rows).gainsByTxnId.size).toBe(0);
    expect(gainTransactions(rows)).toEqual([]);
    for (let m = 1; m <= 12; m += 1) {
      const { gains, summary } = month(rows, m);
      expect(gains).toEqual([]);
      expect(summary.income).toBe(0);
      expect(summary.expense).toBe(0);
    }
  });

  it('card: still invested before the payout, still to pay after it (counting down), then invested 5,000', () => {
    const rows = gameya();
    const expected: Record<number, { invested: number; toPay: number }> = {
      1: { invested: 5_000, toPay: 0 },
      2: { invested: 10_000, toPay: 0 },
      3: { invested: 15_000, toPay: 0 },
      4: { invested: 20_000, toPay: 0 },
      5: { invested: 0, toPay: 20_000 },
      6: { invested: 0, toPay: 15_000 },
      7: { invested: 0, toPay: 10_000 },
      8: { invested: 0, toPay: 5_000 },
      9: { invested: 0, toPay: 0 },
      10: { invested: 5_000, toPay: 0 },
    };
    for (let m = 1; m <= 10; m += 1) {
      const { card } = month(rows, m);
      expect({ m, invested: card?.invested, toPay: card?.toPay, gain: card?.gain }).toEqual({
        m, ...expected[m], gain: 0,
      });
    }
    // investedAsOf keeps its meaning (the "still invested" side only).
    expect(investedAsOf(rows, monthTo(5))).toBe(0);
    expect(investedAsOf(rows, monthTo(10))).toBe(5_000);
  });

  it('renders "E£ 20,000.00 still to pay" in the payout month, no gain, no invested', () => {
    const { card } = month(gameya(), 5);
    render(<NotCountedCard value={card!} locale="en" />);
    const line = screen.getByTestId('not-counted-to-pay');
    expect(within(line).getByText('still to pay')).toBeTruthy();
    expect(within(line).getByText(exact('20,000'))).toBeTruthy();
    expect(screen.queryByTestId('not-counted-gain')).toBeNull();
    expect(screen.queryByTestId('not-counted-invested')).toBeNull();
  });

  it('renders "still invested 5,000" after all 10 payments, and no to-pay line', () => {
    const { card } = month(gameya(), 10);
    render(<NotCountedCard value={card!} locale="en" />);
    expect(within(screen.getByTestId('not-counted-invested')).getByText(exact('5,000'))).toBeTruthy();
    expect(screen.queryByTestId('not-counted-to-pay')).toBeNull();
  });

  it('Arabic label for still to pay', () => {
    const { card } = month(gameya(), 6);
    render(<NotCountedCard value={card!} locale="ar" />);
    expect(within(screen.getByTestId('not-counted-to-pay')).getByText('متبقٍ للدفع')).toBeTruthy();
  });
});

describe('same rows with count_gain on (regression)', () => {
  it.each([
    ['count_gain = true', true],
    ['count_gain absent (pre-migration cache)', undefined],
  ])('%s → 20k gain on the payout, exactly as before', (_label, flag) => {
    setCustomCategories([cat(GAM, flag)]);
    const rows = gameya();
    expect(Object.fromEntries(recognizeGains(rows).gainsByTxnId)).toEqual({ payout: 20_000 });
    const may = month(rows, 5);
    expect(may.summary.income).toBe(20_000);
    expect(may.card?.gain).toBe(20_000);
    expect(may.card?.toPay).toBe(0);
    // High-water mark: never reversed, payments after it are "invested".
    for (let m = 6; m <= 10; m += 1) expect(month(rows, m).summary.income).toBe(0);
    expect(month(rows, 6).card?.invested).toBe(5_000);
    expect(month(rows, 10).card?.invested).toBe(25_000);
  });
});

describe('mix: gain-on investment + gain-off gameya in the same month', () => {
  beforeEach(() => setCustomCategories([cat(INV, true), cat(GAM, false)]));

  function rows(): Transaction[] {
    return [
      ...gameya(),
      tx('expense', 100_000, '2026-04-01T09:00:00Z', { id: 'inv-out', category_slug: INV }),
      tx('income', 120_000, '2026-05-20T09:00:00Z', { id: 'inv-back', category_slug: INV }),
      tx('expense', 50_000, '2026-05-25T09:00:00Z', { id: 'inv-out2', category_slug: INV }),
    ];
  }

  it('only the investment recognises gain; both balances are kept apart, never netted', () => {
    const { gains, summary, card } = month(rows(), 5);
    expect(gains.map((g) => [g.category_slug, g.amount])).toEqual([[INV, 20_000]]);
    expect(summary.income).toBe(20_000);
    expect(summary.expense).toBe(0);
    expect(card).toEqual({ out: 55_000, back: 165_000, gain: 20_000, invested: 50_000, toPay: 20_000 });
  });

  it('renders gain, still invested and still to pay as separate lines', () => {
    const { card } = month(rows(), 5);
    render(<NotCountedCard value={card!} locale="en" />);
    expect(within(screen.getByTestId('not-counted-gain')).getByText(exact('20,000'))).toBeTruthy();
    expect(within(screen.getByTestId('not-counted-invested')).getByText(exact('50,000'))).toBeTruthy();
    expect(within(screen.getByTestId('not-counted-to-pay')).getByText(exact('20,000'))).toBeTruthy();
  });
});
