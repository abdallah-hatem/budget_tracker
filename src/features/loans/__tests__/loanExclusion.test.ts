/**
 * GUARD: loan money is never spending or income (§12). Runs a loan row
 * (and its twin with no loan link, as a control) through EVERY entry point
 * that computes a total, and scans the source so a new total path that
 * forgets the rule fails here.
 */
import * as fs from 'fs';
import * as path from 'path';
import { summarize, notCountedTotals } from '../../dashboard/summary';
import { computeStats } from '../../stats/statsCompute';
import { monthlyBuckets } from '../../stats/statsRanges';
import { budgetSpend } from '../../budgets/useBudgets';
import { buildWidgetSnapshot } from '../../widget/snapshot';
import { computeYearView, computeMonthDays, computeMonthDetail } from '../../categoryView/compute';
import { recognizeGains, gainTransactions, balancesAsOf } from '../../categories/gains';
import { countsInTotals, setCustomCategories, clearCustomCategories } from '../../../lib/categories';
import { isLoanMoney } from '../../../lib/loanMoney';
import { withoutLoanMoney } from '../../../../supabase/functions/_shared/loanMoney';
import type { Category, LoanRole, Transaction } from '../../../types';

const DAY = new Date(2026, 11, 7, 12).toISOString();
const NOW = new Date(2026, 11, 7, 18);
const DEC = { year: 2026, month: 11 };
const NONE: ReadonlySet<string> = new Set();
const FLAG: Category = {
  slug: 'c_inv', name_en: 'Invest', name_ar: 'Invest', kind: 'expense', icon: 'x', color: '#111',
  sort_order: 1, user_id: 'u1', exclude_from_totals: true, count_gain: true,
};

function tx(type: 'expense' | 'income', slug: string, role: LoanRole | null, amount = 100, id = Math.random().toString(36)): Transaction {
  return {
    id, user_id: 'u1', type, amount, currency: 'EGP', category_slug: slug, note: null, raw_text: null,
    source: 'text', status: 'confirmed', confidence: null, account_id: 'a', occurred_at: DAY, created_at: DAY,
    is_internal_transfer: false, loan_id: role ? 'loan1' : null, loan_role: role,
  };
}

/** Every loan-money row the app can hold, in an ordinary and a flagged category. */
const LOAN_ROWS: Transaction[] = [
  tx('expense', 'loan_out', 'lend'),
  tx('income', 'loan_in', 'repay'),
  tx('income', 'loan_in', 'forgive_offset'),
  tx('expense', 'food', 'lend'),
  tx('income', 'salary', 'repay'),
  tx('expense', FLAG.slug, 'lend'),
  tx('income', FLAG.slug, 'repay'),
];

beforeAll(() => setCustomCategories([FLAG]));
afterAll(() => clearCustomCategories());

describe('every total entry point drops loan money', () => {
  it.each(LOAN_ROWS.map((r) => [`${r.loan_role} in ${r.category_slug}`, r] as const))('%s', (_n, row) => {
    expect(isLoanMoney(row)).toBe(true);
    expect(countsInTotals(row)).toBe(false);
    expect(countsInTotals(row, NONE)).toBe(false); // "Include not-counted" on

    // Home: both switch positions.
    expect(summarize([row]).expense + summarize([row]).income).toBe(0);
    expect(summarize([row], undefined, NONE).expense + summarize([row], undefined, NONE).income).toBe(0);
    // "Not counted" card + gain recognition.
    expect(notCountedTotals([row])).toBeNull();
    expect(recognizeGains([row]).investedBySlug.size).toBe(0);
    expect(gainTransactions([row])).toEqual([]);
    expect(balancesAsOf([row])).toEqual({ invested: 0, toPay: 0 });
    // Statistics (both switch positions) + trend.
    for (const ex of [undefined, NONE]) {
      expect(computeStats([row], row.type, 1, undefined, ex).total).toBe(0);
      expect(monthlyBuckets([row], 1, row.type, 12, undefined, ex)).toEqual([]);
    }
    // Budgets (client) + the daily check (server rule).
    expect(budgetSpend([row], { scope: 'overall', category_slug: null }, new Date(2026, 11, 1))).toBe(0);
    expect(withoutLoanMoney([row])).toEqual([]);
    // Widget.
    const snap = buildWidgetSnapshot({ summary: summarize([row]), transactions: [row], locale: 'en', now: NOW });
    expect(snap.categories).toEqual([]);
    expect(snap.today).toBe(buildWidgetSnapshot({ summary: summarize([]), transactions: [], locale: 'en', now: NOW }).today);
    // Category view: year tiles, month detail, day calendar.
    const category = { slug: row.category_slug, kind: row.type, exclude_from_totals: row.category_slug === FLAG.slug, count_gain: true };
    expect(computeYearView({ txns: [row], category, year: 2026, startDay: 1, now: NOW }).total).toBe(0);
    expect(computeMonthDays({ txns: [row], category, key: DEC, startDay: 1, now: NOW }).total).toBe(0);
    expect(computeMonthDetail({ txns: [row], category, key: DEC, startDay: 1, now: NOW }).total).toBe(0);
  });

  it('control: the same rows without a loan link DO count, and forgiveness counts', () => {
    const plain = tx('expense', 'food', null);
    expect(summarize([plain]).expense).toBe(100);
    expect(budgetSpend([plain], { scope: 'overall', category_slug: null }, new Date(2026, 11, 1))).toBe(100);
    const forgiven = tx('expense', 'food', 'forgive');
    expect(isLoanMoney(forgiven)).toBe(false);
    expect(summarize([forgiven]).expense).toBe(100);
    expect(computeStats([forgiven], 'expense', 1).total).toBe(100);
    expect(withoutLoanMoney([forgiven])).toHaveLength(1);
    expect(computeYearView({ txns: [forgiven], category: { slug: 'food', kind: 'expense' }, year: 2026, startDay: 1, now: NOW }).total).toBe(100);
  });
});

/**
 * Source scan: a file that filters CONFIRMED rows (the mark of a total) must
 * apply the loan rule — through countsInTotals() or isLoanMoney(). Files that
 * only read or list (not total) are allow-listed with the reason.
 */
describe('no total path forgets the rule', () => {
  const ROOT = path.resolve(__dirname, '../../../..');
  const ALLOW: Record<string, string> = {
    'app/statistics.tsx': 'only decides whether the "Include not-counted" switch shows; totals go through summarize/computeStats',
    'src/features/loans/math.ts': 'the loans screen itself (loan money is its subject)',
  };
  function walk(dir: string, out: string[] = []): string[] {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name === '__tests__' || e.name === 'testing' || e.name.startsWith('.')) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p, out);
      else if (/\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name)) out.push(p);
    }
    return out;
  }
  const files = [...walk(path.join(ROOT, 'src')), ...walk(path.join(ROOT, 'app'))];

  it('finds the total paths it guards', () => {
    expect(files.length).toBeGreaterThan(50);
  });

  it('every file that totals confirmed rows applies the loan rule', () => {
    const offenders: string[] = [];
    for (const f of files) {
      const rel = path.relative(ROOT, f);
      const src = fs.readFileSync(f, 'utf8');
      if (!/status\s*[!=]==\s*'confirmed'/.test(src)) continue;
      if (ALLOW[rel]) continue;
      if (!/countsInTotals|isLoanMoney/.test(src)) offenders.push(rel);
    }
    expect(offenders).toEqual([]);
  });

  it('the server budget check reads loan columns and drops loan money in both queries', () => {
    const src = fs.readFileSync(path.join(ROOT, 'supabase/functions/budget-check/index.ts'), 'utf8');
    expect(src.match(/withoutLoanMoney\(/g)?.length).toBe(2);
    expect(src.match(/loan_id, loan_role/g)?.length).toBe(2);
  });
});
