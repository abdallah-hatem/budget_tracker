import {
  categoryMode,
  computeMonthDays,
  computeMonthDetail,
  computeYearView,
  heatAlpha,
  monthParam,
  parseMonthParam,
  pickMonthlyBudget,
  whereItWent,
  type CategoryInfo,
} from '../compute';
import type { Transaction, TxnType } from '../../../types';
import type { Budget } from '../../budgets/types';
import { monthRange } from '../../dashboard/monthRange';
import { summarize } from '../../dashboard/summary';

// Timestamps are built from LOCAL date parts, so every scenario means the same
// thing in any timezone the suite runs in (the app buckets by local time).
const local = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m, d, h, min).toISOString();

let seq = 0;
function tx(
  occurred_at: string,
  amount: number,
  opts: Partial<Transaction> & { type?: TxnType } = {},
): Transaction {
  seq += 1;
  return {
    id: `t${seq}`,
    user_id: 'u',
    type: 'expense',
    amount,
    currency: 'EGP',
    category_slug: 'food',
    note: null,
    raw_text: null,
    source: 'text',
    status: 'confirmed',
    confidence: null,
    account_id: null,
    occurred_at,
    created_at: occurred_at,
    ...opts,
  };
}

const FOOD: CategoryInfo = { slug: 'food', kind: 'expense' };
const SALARY: CategoryInfo = { slug: 'salary', kind: 'income' };
const INVEST: CategoryInfo = { slug: 'c_inv', kind: 'expense', exclude_from_totals: true, count_gain: true };
const GAMEYA: CategoryInfo = { slug: 'c_gam', kind: 'expense', exclude_from_totals: true, count_gain: false };

function budget(amount: number, period: Budget['period'] = 'monthly', slug = 'food'): Budget {
  return { id: `b-${period}`, user_id: 'u', scope: 'category', category_slug: slug, period, amount, warn_pct: 80 };
}

// "Today" for the year scenarios: 15 June 2026, midday local.
const NOW = new Date(2026, 5, 15, 12);

// Food in 2026: Jan nothing (first row is in Feb), Feb 2,000 (two payments),
// Mar 0, Apr 1,000, May 3,000, Jun 5,000 so far, plus an Aug future-dated row.
function foodYear(): Transaction[] {
  return [
    tx(local(2026, 1, 3), 1500, { note: 'Talabat' }),
    tx(local(2026, 1, 20), 500, { note: 'Bakery' }),
    tx(local(2026, 3, 10), 1000),
    tx(local(2026, 4, 1), 1000, { note: 'Talabat' }),
    tx(local(2026, 4, 28), 2000, { note: 'Gourmet' }),
    tx(local(2026, 5, 2), 4000, { note: 'Talabat' }),
    tx(local(2026, 5, 14), 1000, { note: 'talabat ' }),
    tx(local(2026, 7, 5), 999), // future-dated (August)
    // Never counted in Food's figure:
    tx(local(2026, 4, 5), 700, { type: 'income' }), // a refund row of the wrong type
    tx(local(2026, 4, 6), 800, { status: 'pending' }),
    tx(local(2026, 4, 7), 900, { is_internal_transfer: true }),
    tx(local(2026, 4, 8), 600, { category_slug: 'transport' }),
  ];
}

describe('categoryMode', () => {
  it('expense / income by kind; "Don\'t count in totals" wins over kind', () => {
    expect(categoryMode(FOOD)).toBe('expense');
    expect(categoryMode(SALARY)).toBe('income');
    expect(categoryMode(INVEST)).toBe('notCounted');
    expect(categoryMode({ slug: 'x', kind: 'income', exclude_from_totals: true })).toBe('notCounted');
  });
});

describe('computeYearView — year of month tiles', () => {
  const view = computeYearView({ txns: foodYear(), category: FOOD, year: 2026, startDay: 1, now: NOW });

  it('year total = Feb 2,000 + Apr 1,000 + May 3,000 + Jun 5,000 = 11,000 (wrong type, pending, transfer, other category and the future month left out)', () => {
    expect(view.total).toBe(11000);
    expect(view.months.map((m) => m.total)).toEqual([0, 2000, 0, 1000, 3000, 5000, 0, 0, 0, 0, 0, 0]);
    expect(view.months[1].count).toBe(2);
  });

  it('average uses complete months since the first transaction only: (2,000+0+1,000+3,000)/4 = 1,500 — January (before Feb) and June (so far) excluded', () => {
    expect(view.completeMonths).toBe(4);
    expect(view.avgPerMonth).toBe(1500);
  });

  it('current month is "current", later months "future" and empty even with a future-dated row', () => {
    expect(view.months[5].status).toBe('current');
    expect(view.months[4].status).toBe('past');
    expect(view.months.slice(6).every((m) => m.status === 'future' && m.total === 0)).toBe(true);
  });

  it('highest month = June 5,000; lowest complete month = March 0', () => {
    expect(view.highest?.key.month).toBe(5);
    expect(view.lowest?.key.month).toBe(2);
    expect(view.lowest?.total).toBe(0);
  });

  it('heat strength is relative to the highest month: May 3,000 / 5,000 = 0.6', () => {
    expect(view.months[5].intensity).toBe(1);
    expect(view.months[4].intensity).toBeCloseTo(0.6);
    expect(view.months[2].intensity).toBe(0);
  });

  it('opens on the current month in the current year', () => {
    expect(view.defaultMonth).toBe(5);
  });

  it('a past year opens on its highest month', () => {
    const rows = [tx(local(2025, 2, 5), 100), tx(local(2025, 8, 5), 900), tx(local(2025, 10, 5), 300)];
    const v = computeYearView({ txns: rows, category: FOOD, year: 2025, startDay: 1, now: NOW });
    expect(v.defaultMonth).toBe(8);
    // Every 2025 month is complete; only Mar..Dec are on/after the first row.
    expect(v.completeMonths).toBe(10);
    expect(v.avgPerMonth).toBe(130); // 1,300 / 10
  });

  it('without a budget there is no budget figure and no over-budget count', () => {
    expect(view.budgetAmount).toBeNull();
    expect(view.overBudgetMonths).toBeNull();
    expect(view.months[4].budget).toBeNull();
  });
});

describe('computeYearView — budget 2,500 / month', () => {
  const view = computeYearView({
    txns: foodYear(),
    category: FOOD,
    year: 2026,
    startDay: 1,
    now: NOW,
    budget: budget(2500),
  });

  it('% of budget per month: Feb 2,000 → 80%, Apr 1,000 → 40%, Jun 5,000 → 200%', () => {
    expect(view.months[1].budget?.pct).toBe(80);
    expect(view.months[3].budget?.pct).toBe(40);
    expect(view.months[5].budget?.pct).toBe(200);
    expect(view.months[3].budget?.remaining).toBe(1500);
  });

  it('May (3,000) and June (5,000) went over → 2 months; future months carry no budget', () => {
    expect(view.overBudgetMonths).toBe(2);
    expect(view.months[7].budget).toBeNull();
    expect(view.budgetAmount).toBe(2500);
  });

  it('spending exactly the cap counts as reached (same rule as the Budgets screen), compared in cents: 0.1 + 0.2 = 0.30', () => {
    const rows = [tx(local(2026, 3, 1), 0.1), tx(local(2026, 3, 2), 0.2)];
    const v = computeYearView({ txns: rows, category: FOOD, year: 2026, startDay: 1, now: NOW, budget: budget(0.3) });
    expect(v.months[3].total).toBe(0.3);
    expect(v.months[3].budget?.tone).toBe('over');
    expect(v.overBudgetMonths).toBe(1);
  });
});

describe('pickMonthlyBudget', () => {
  it('takes the category\'s monthly budget, never a weekly or overall one', () => {
    const overall: Budget = { ...budget(9000), id: 'o', scope: 'overall', category_slug: null };
    expect(pickMonthlyBudget([overall, budget(100, 'weekly')], 'food')).toBeNull();
    expect(pickMonthlyBudget([budget(100, 'weekly'), budget(2500)], 'food')?.amount).toBe(2500);
    expect(pickMonthlyBudget([budget(2500, 'monthly', 'transport')], 'food')).toBeNull();
  });
});

describe('computeMonthDetail — the selected month card', () => {
  const rows = foodYear();
  const detail = (month: number, b?: Budget) =>
    computeMonthDetail({ txns: rows, category: FOOD, key: { year: 2026, month }, startDay: 1, budget: b });

  it('June 5,000 vs May 3,000 → 67% more', () => {
    expect(detail(5).change).toEqual({ kind: 'more', pct: 67 });
    expect(detail(5).prevTotal).toBe(3000);
  });

  it('March 0 vs February 2,000 → 100% less', () => {
    expect(detail(2).change).toEqual({ kind: 'less', pct: 100 });
  });

  it('April 1,000 after a 0 March → "new" (no percentage on a zero base)', () => {
    expect(detail(3).change).toEqual({ kind: 'new' });
  });

  it('January 0 after a 0 December → nothing to compare', () => {
    expect(detail(0).change).toEqual({ kind: 'none' });
  });

  it('same amount as last month → "same"', () => {
    const r = [tx(local(2026, 0, 5), 250), tx(local(2026, 1, 5), 250)];
    const d = computeMonthDetail({ txns: r, category: FOOD, key: { year: 2026, month: 1 }, startDay: 1 });
    expect(d.change).toEqual({ kind: 'same' });
  });

  it('June: 2 payments, average 2,500', () => {
    expect(detail(5).count).toBe(2);
    expect(detail(5).avgPayment).toBe(2500);
  });

  it('budget 2,500: June is 200% used, 0 left, 2,500 over; April is 40% used, 1,500 left', () => {
    const jun = detail(5, budget(2500));
    expect(jun.budget?.pct).toBe(200);
    expect(jun.budget?.remaining).toBe(0);
    expect(jun.overBy).toBe(2500);
    const apr = detail(3, budget(2500));
    expect(apr.budget?.pct).toBe(40);
    expect(apr.budget?.remaining).toBe(1500);
    expect(apr.overBy).toBe(0);
  });

  it('where it went in June: "Talabat" + "talabat " merge into one 5,000 bucket', () => {
    expect(detail(5).where).toEqual([{ label: 'Talabat', total: 5000, count: 2, share: 1 }]);
  });

  it('a normal category has no not-counted extras', () => {
    expect(detail(5).notCounted).toBeNull();
  });
});

describe('whereItWent', () => {
  it('groups trimmed + case-insensitive, keeps the first spelling, puts note-less rows in one bucket, sorts by total, caps at the limit', () => {
    const r = [
      tx(local(2026, 0, 1), 100, { note: 'Talabat' }),
      tx(local(2026, 0, 2), 50, { note: '  TALABAT ' }),
      tx(local(2026, 0, 3), 300, { note: null }),
      tx(local(2026, 0, 4), 20, { note: '   ' }),
      tx(local(2026, 0, 5), 80, { note: 'Bakery' }),
      tx(local(2026, 0, 6), 10, { note: 'Kiosk' }),
    ];
    const out = whereItWent(r, 3);
    expect(out.map((w) => [w.label, w.total, w.count])).toEqual([
      [null, 320, 2],
      ['Talabat', 150, 2],
      ['Bakery', 80, 1],
    ]);
    expect(out[0].share).toBeCloseTo(320 / 560);
  });

  it('nothing in → nothing out', () => {
    expect(whereItWent([], 3)).toEqual([]);
  });
});

describe('not-counted categories (exclude_from_totals)', () => {
  // Invest 100,000 in Jan; 120,000 comes back in March (20,000 profit) and
  // 5,000 more goes in the same month.
  const rows = [
    tx(local(2026, 0, 10), 100000, { category_slug: 'c_inv' }),
    tx(local(2026, 2, 5), 120000, { category_slug: 'c_inv', type: 'income' }),
    tx(local(2026, 2, 20), 5000, { category_slug: 'c_inv' }),
  ];

  it('main figure is money OUT: year 105,000 (Jan 100,000, Mar 5,000); the 120,000 back is not in it', () => {
    const v = computeYearView({ txns: rows, category: INVEST, year: 2026, startDay: 1, now: NOW });
    expect(v.mode).toBe('notCounted');
    expect(v.total).toBe(105000);
    expect(v.months[0].total).toBe(100000);
    expect(v.months[2].total).toBe(5000);
  });

  it('March card: out 5,000, in 120,000, recognised profit 20,000 (gains.ts rule)', () => {
    const d = computeMonthDetail({ txns: rows, category: INVEST, key: { year: 2026, month: 2 }, startDay: 1 });
    expect(d.total).toBe(5000);
    expect(d.notCounted).toEqual({ in: 120000, gain: 20000 });
  });

  it('January card: out 100,000, nothing back, no profit yet', () => {
    const d = computeMonthDetail({ txns: rows, category: INVEST, key: { year: 2026, month: 0 }, startDay: 1 });
    expect(d.notCounted).toEqual({ in: 0, gain: 0 });
  });

  it('"Count profit as income" off (gameya): the money in is shown, profit is null', () => {
    const g = rows.map((t) => ({ ...t, category_slug: 'c_gam' }));
    const d = computeMonthDetail({ txns: g, category: GAMEYA, key: { year: 2026, month: 2 }, startDay: 1 });
    expect(d.notCounted).toEqual({ in: 120000, gain: null });
  });

  it('a budget never applies to a not-counted category', () => {
    const v = computeYearView({
      txns: rows,
      category: INVEST,
      year: 2026,
      startDay: 1,
      now: NOW,
      budget: budget(1000, 'monthly', 'c_inv'),
    });
    expect(v.budgetAmount).toBeNull();
    expect(v.overBudgetMonths).toBeNull();
  });
});

describe('income categories', () => {
  it('sum income rows only; a budget is ignored', () => {
    const rows = [
      tx(local(2026, 4, 1), 30000, { category_slug: 'salary', type: 'income' }),
      tx(local(2026, 4, 2), 500, { category_slug: 'salary', type: 'expense' }),
    ];
    const v = computeYearView({
      txns: rows,
      category: SALARY,
      year: 2026,
      startDay: 1,
      now: NOW,
      budget: budget(100, 'monthly', 'salary'),
    });
    expect(v.mode).toBe('income');
    expect(v.total).toBe(30000);
    expect(v.budgetAmount).toBeNull();
  });
});

describe('empty category / empty year', () => {
  it('no rows: zero total, no average, no highest/lowest, opens on the current month', () => {
    const v = computeYearView({ txns: [], category: FOOD, year: 2026, startDay: 1, now: NOW });
    expect(v.total).toBe(0);
    expect(v.avgPerMonth).toBeNull();
    expect(v.highest).toBeNull();
    expect(v.lowest).toBeNull();
    expect(v.firstKey).toBeNull();
    expect(v.defaultMonth).toBe(5);
  });

  it('an empty past year opens on December', () => {
    const v = computeYearView({ txns: [tx(local(2026, 1, 1), 10)], category: FOOD, year: 2025, startDay: 1, now: NOW });
    expect(v.total).toBe(0);
    expect(v.avgPerMonth).toBeNull(); // every 2025 month is before the first row
    expect(v.defaultMonth).toBe(11);
  });
});

describe('date boundaries follow the dashboard (local midnight, start-of-month day)', () => {
  it('tests run in Africa/Cairo (pinned in jest.config.js), UTC+2 in November', () => {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe('Africa/Cairo');
    expect(new Date('2026-11-15T12:00:00Z').getTimezoneOffset()).toBe(-120);
  });

  it('a row at 00:30 Cairo on 1 Nov (22:30 UTC on 31 Oct) is November, not October', () => {
    const atMidnight = '2026-10-31T22:30:00.000Z';
    expect(atMidnight.slice(0, 10)).toBe('2026-10-31'); // its UTC date
    const rows = [tx(atMidnight, 70), tx('2026-10-31T21:59:00.000Z', 30)]; // 23:59 Cairo, 31 Oct
    const now = new Date(2026, 11, 7, 12);
    const v = computeYearView({ txns: rows, category: FOOD, year: 2026, startDay: 1, now });
    expect(v.months[10].total).toBe(70);
    expect(v.months[9].total).toBe(30);
  });

  it('with the month starting on the 25th, 10 July belongs to "June" (25 Jun – 24 Jul)', () => {
    const rows = [tx(local(2026, 6, 10), 400), tx(local(2026, 6, 25, 0, 5), 60)];
    const now = new Date(2026, 7, 30, 12);
    const v = computeYearView({ txns: rows, category: FOOD, year: 2026, startDay: 25, now });
    expect(v.months[5].total).toBe(400);
    expect(v.months[6].total).toBe(60);
  });
});

describe('computeMonthDays — the day calendar', () => {
  const now = new Date(2026, 11, 7, 12); // 7 Dec 2026
  const rows = [
    tx(local(2026, 10, 1, 0, 30), 70, { note: 'Kiosk' }), // first minute-ish of 1 Nov
    tx(local(2026, 10, 1, 13), 30, { note: 'kiosk' }),
    tx(local(2026, 10, 14), 500, { note: 'Gourmet' }),
    tx(local(2026, 10, 30, 23, 59), 25), // last minute of 30 Nov
    tx(local(2026, 11, 1, 0, 0), 999), // 1 Dec 00:00 — not November
  ];
  const nov = computeMonthDays({ txns: rows, category: FOOD, key: { year: 2026, month: 10 }, startDay: 1, now });

  it('30 days; 1 Nov 2026 is a Sunday → 1 blank cell in a Saturday-first week', () => {
    expect(nov.dayCount).toBe(30);
    expect(nov.days[0].day).toBe(1);
    expect(nov.days[29].day).toBe(30);
    expect(nov.leadingBlanks).toBe(1);
  });

  it('first and last day buckets: 1 Nov = 70 + 30 = 100, 30 Nov = 25; 1 Dec 00:00 stays out', () => {
    expect(nov.days[0].total).toBe(100);
    expect(nov.days[0].count).toBe(2);
    expect(nov.days[29].total).toBe(25);
    expect(nov.total).toBe(625);
    expect(nov.count).toBe(4);
  });

  it('3 of 30 days with spend, 27 days with none (whole month elapsed), average payment 156.25', () => {
    expect(nov.activeDays).toBe(3);
    expect(nov.zeroDays).toBe(27);
    expect(nov.avgPayment).toBe(156.25);
  });

  it('biggest day is 14 Nov (500); a past month opens on it', () => {
    expect(nov.biggestDay?.day).toBe(14);
    expect(nov.defaultDay).toBe(nov.biggestDay?.dateKey);
    expect(nov.days[13].intensity).toBe(1);
    expect(nov.days[0].intensity).toBeCloseTo(0.2);
  });

  it('a day lists its rows newest first', () => {
    expect(nov.days[0].txns.map((t) => t.amount)).toEqual([30, 70]);
  });

  it('where it went (top 5): Gourmet 500, Kiosk 100, no note 25', () => {
    expect(nov.where.map((w) => [w.label, w.total])).toEqual([
      ['Gourmet', 500],
      ['Kiosk', 100],
      [null, 25],
    ]);
  });

  it('the current month opens on today, counts only elapsed empty days, and dims the rest', () => {
    const dec = computeMonthDays({ txns: rows, category: FOOD, key: { year: 2026, month: 11 }, startDay: 1, now });
    expect(dec.status).toBe('current');
    expect(dec.defaultDay).toBe(dec.days[6].dateKey); // 7 Dec
    expect(dec.days[6].status).toBe('current');
    expect(dec.days[7].status).toBe('future');
    expect(dec.zeroDays).toBe(6); // 2–7 Dec (1 Dec has 999)
    expect(dec.leadingBlanks).toBe(3); // 1 Dec 2026 is a Tuesday: Sat, Sun, Mon blank
  });

  it('a custom month (start day 25) runs 25 Oct – 24 Nov: 31 days', () => {
    const m = computeMonthDays({ txns: rows, category: FOOD, key: { year: 2026, month: 9 }, startDay: 25, now });
    expect(m.dayCount).toBe(31);
    expect(m.days[0]).toMatchObject({ day: 25, month: 9 });
    expect(m.days[30]).toMatchObject({ day: 24, month: 10 });
    expect(m.total).toBe(600); // 1 Nov 100 + 14 Nov 500
  });

  it('the midnight row (22:30 UTC on 31 Oct) sits on 1 Nov in the calendar', () => {
    const m = computeMonthDays({
      txns: [tx('2026-10-31T22:30:00.000Z', 40)],
      category: FOOD,
      key: { year: 2026, month: 10 },
      startDay: 1,
      now,
    });
    expect(m.days[0].total).toBe(40);
  });

  it('not-counted category: in + profit for the month come along', () => {
    const inv = [
      tx(local(2026, 0, 10), 1000, { category_slug: 'c_inv' }),
      tx(local(2026, 1, 10), 1300, { category_slug: 'c_inv', type: 'income' }),
    ];
    const feb = computeMonthDays({ txns: inv, category: INVEST, key: { year: 2026, month: 1 }, startDay: 1, now });
    expect(feb.total).toBe(0);
    expect(feb.notCounted).toEqual({ in: 1300, gain: 300 });
  });
});

describe('helpers', () => {
  it('month route param round-trips and rejects junk', () => {
    expect(monthParam({ year: 2026, month: 10 })).toBe('2026-11');
    expect(parseMonthParam('2026-11')).toEqual({ year: 2026, month: 10 });
    expect(parseMonthParam('2026-13')).toBeNull();
    expect(parseMonthParam('nope')).toBeNull();
    expect(parseMonthParam(undefined)).toBeNull();
  });

  it('heat alpha: 0 for nothing, a visible floor for a little, strongest at the max', () => {
    expect(heatAlpha(0)).toBe(0);
    expect(heatAlpha(0.01)).toBeGreaterThan(0.14);
    expect(heatAlpha(1)).toBeCloseTo(0.8);
  });
});

describe('a budget applies only from the month it was created', () => {
  // 3,000 a month Jan–Nov 2026; budget 2,500 created 10 Nov; today 7 Dec.
  const now = new Date(2026, 11, 7, 12);
  const rows = Array.from({ length: 11 }, (_, m) => tx(local(2026, m, 5), 3000));
  const b: Budget = { ...budget(2500), created_at: new Date(2026, 10, 10, 9).toISOString() };
  const view = computeYearView({ txns: rows, category: FOOD, year: 2026, startDay: 1, now, budget: b });

  it('Jan–Oct show no budget line (even though each spent 3,000 > 2,500)', () => {
    expect(view.months.slice(0, 10).every((m) => m.budget === null)).toBe(true);
  });

  it('November is over; December (so far 0) is 0%; "over in 1 of 2 months"', () => {
    expect(view.months[10].budget?.tone).toBe('over');
    expect(view.months[11].budget?.pct).toBe(0);
    expect(view.overBudgetMonths).toBe(1);
    expect(view.budgetMonths).toBe(2);
  });

  it('October\'s card has no budget; November\'s does', () => {
    const oct = computeMonthDetail({ txns: rows, category: FOOD, key: { year: 2026, month: 9 }, startDay: 1, budget: b });
    const nov = computeMonthDetail({ txns: rows, category: FOOD, key: { year: 2026, month: 10 }, startDay: 1, budget: b });
    expect(oct.budget).toBeNull();
    expect(oct.overBy).toBe(0);
    expect(nov.overBy).toBe(500);
  });

  it('a year entirely before the budget has no budget months', () => {
    const v = computeYearView({
      txns: [tx(local(2025, 4, 1), 9000)],
      category: FOOD,
      year: 2025,
      startDay: 1,
      now,
      budget: b,
    });
    expect(v.budgetMonths).toBe(0);
    expect(v.overBudgetMonths).toBe(0);
  });
});

describe('spend exactly at the cap (§10: spend ≥ cap is "over")', () => {
  it('2,500 of 2,500 → tone over, 100%, over by 0 (the card says "reached", never "0 left")', () => {
    const d = computeMonthDetail({
      txns: [tx(local(2026, 3, 3), 1000), tx(local(2026, 3, 9), 1500)],
      category: FOOD,
      key: { year: 2026, month: 3 },
      startDay: 1,
      budget: budget(2500),
    });
    expect(d.budget?.tone).toBe('over');
    expect(d.budget?.pct).toBe(100);
    expect(d.overBy).toBe(0);
  });
});

describe('the current month compares to the same days of the previous month', () => {
  // Today 10 June. June so far: 400. May: 300 on the 5th, 1,000 on the 20th.
  const rows = [tx(local(2026, 5, 2), 400), tx(local(2026, 4, 5), 300), tx(local(2026, 4, 20), 1000)];
  const now = new Date(2026, 5, 10, 12);

  it('June 1–10 (400) vs May 1–10 (300) → 33% more, partialDays 10', () => {
    const d = computeMonthDetail({ txns: rows, category: FOOD, key: { year: 2026, month: 5 }, startDay: 1, now });
    expect(d.partialDays).toBe(10);
    expect(d.prevTotal).toBe(300);
    expect(d.change).toEqual({ kind: 'more', pct: 33 });
  });

  it('a row on 10 May late evening counts (day 10 is included); 11 May does not', () => {
    const r = [...rows, tx(local(2026, 4, 10, 23, 30), 100), tx(local(2026, 4, 11, 0, 10), 5000)];
    const d = computeMonthDetail({ txns: r, category: FOOD, key: { year: 2026, month: 5 }, startDay: 1, now });
    expect(d.prevTotal).toBe(400);
    expect(d.change).toEqual({ kind: 'same' });
  });

  it('a complete month keeps the whole-month comparison: May 1,300 vs April 0 → new, partialDays null', () => {
    const d = computeMonthDetail({ txns: rows, category: FOOD, key: { year: 2026, month: 4 }, startDay: 1, now });
    expect(d.partialDays).toBeNull();
    expect(d.prevTotal).toBe(0);
    expect(d.change).toEqual({ kind: 'new' });
  });

  it('start day 25: on 1 July, "June" (from 25 Jun) is 7 days in → compared with 25–31 May', () => {
    const r = [tx(local(2026, 5, 26), 200), tx(local(2026, 4, 27), 100), tx(local(2026, 5, 1), 999)];
    const d = computeMonthDetail({
      txns: r,
      category: FOOD,
      key: { year: 2026, month: 5 },
      startDay: 25,
      now: new Date(2026, 6, 1, 12),
    });
    expect(d.partialDays).toBe(7);
    expect(d.prevTotal).toBe(100); // 1 June (999) is day 8 of "May" — outside the window
    expect(d.change).toEqual({ kind: 'more', pct: 100 });
  });

  it('without `now` (or for a past month) the whole previous month is used', () => {
    const d = computeMonthDetail({ txns: rows, category: FOOD, key: { year: 2026, month: 5 }, startDay: 1 });
    expect(d.partialDays).toBeNull();
    expect(d.prevTotal).toBe(1300);
  });
});

describe('a windowed history with an explicit first transaction (firstAt)', () => {
  it('first row March 2025, only 2026 rows loaded: all 5 complete 2026 months average in → 1,000 / 5 = 200', () => {
    const v = computeYearView({
      txns: [tx(local(2026, 1, 3), 1000)],
      category: FOOD,
      year: 2026,
      startDay: 1,
      now: NOW,
      firstAt: new Date(2025, 2, 4).toISOString(),
    });
    expect(v.firstKey).toEqual({ year: 2025, month: 2 });
    expect(v.completeMonths).toBe(5);
    expect(v.avgPerMonth).toBe(200);
  });

  it('firstAt null (no rows at all) → no average', () => {
    const v = computeYearView({ txns: [], category: FOOD, year: 2026, startDay: 1, now: NOW, firstAt: null });
    expect(v.avgPerMonth).toBeNull();
  });
});

describe('parity with the dashboard: monthRange + summarize give the same month totals', () => {
  // Rows around every kind of edge: local midnight on the 1st, the 24th/25th
  // (start day 25), month ends, a transfer, a pending row, another category.
  const fixture: Transaction[] = [];
  for (let m = 0; m < 12; m++) {
    fixture.push(
      tx(local(2026, m, 1, 0, 15), 10 + m),
      tx(local(2026, m, 24, 23, 50), 100.1),
      tx(local(2026, m, 25, 0, 5), 7.35),
      tx(local(2026, m, 28, 12), 55),
      tx(local(2026, m, 12), 999, { is_internal_transfer: true }),
      tx(local(2026, m, 13), 888, { status: 'pending' }),
      tx(local(2026, m, 14), 777, { category_slug: 'transport' }),
    );
  }
  fixture.push(tx(local(2025, 11, 30), 42)); // December before
  const now = new Date(2027, 1, 1, 12); // every 2026 month complete

  for (const startDay of [1, 25]) {
    it(`start day ${startDay}: every month of 2026 matches the dashboard to the piastre`, () => {
      const view = computeYearView({ txns: fixture, category: FOOD, year: 2026, startDay, now });
      for (let m = 0; m < 12; m++) {
        const { from, to } = monthRange({ year: 2026, month: m }, startDay);
        const inMonth = fixture.filter(
          (r) => r.category_slug === 'food' && Date.parse(r.occurred_at) >= Date.parse(from) && Date.parse(r.occurred_at) < Date.parse(to),
        );
        const dashboard = summarize(inMonth).expense;
        expect(Math.round(view.months[m].total * 100)).toBe(Math.round(dashboard * 100));
      }
    });
  }
});
