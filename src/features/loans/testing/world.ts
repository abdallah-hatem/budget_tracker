/**
 * TEST-ONLY: the scenarios' shared fixture and "what does the app show"
 * readers, built on fakeLedger.ts and the REAL total functions (the same ones
 * Home, Statistics, budgets, the widget and the category view call).
 */
import { summarize, notCountedTotals } from '../../dashboard/summary';
import { monthRange, type MonthKey } from '../../dashboard/monthRange';
import { gainTransactions, balancesAsOf } from '../../categories/gains';
import { computeStats } from '../../stats/statsCompute';
import { budgetSpend } from '../../budgets/useBudgets';
import { monthlyCycle } from '../../budgets/cycles';
import { buildWidgetSnapshot } from '../../widget/snapshot';
import { computeYearView } from '../../categoryView/compute';
import { categoryBySlug, setCustomCategories, CATEGORIES } from '../../../lib/categories';
import { computeLoans, groupLoans, summarizeLoans } from '../math';
import { createFakeLedger, type FakeLedger } from './fakeLedger';
import type { Account, Category, Transaction, TxnType } from '../../../types';

export const NO_EXCLUSIONS: ReadonlySet<string> = new Set();

/** Local noon on a calendar day ("2026-12-07") → ISO. */
export function at(day: string, hh = 12, mm = 0): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, hh, mm).toISOString();
}

export function dayDate(day: string, hh = 12): Date {
  return new Date(at(day, hh));
}

export function makeWorld(opts: { startDay?: number; custom?: Category[] } = {}) {
  const accounts: Account[] = [
    { id: 'acc-main', user_id: 'u1', name: 'Main', opening_balance: 10000, is_default: true, currency: 'EGP', created_at: at('2026-01-01') },
    { id: 'acc-cib', user_id: 'u1', name: 'CIB', opening_balance: 5000, is_default: false, currency: 'EGP', created_at: at('2026-01-01') },
    { id: 'acc-b', user_id: 'u2', name: 'B main', opening_balance: 100, is_default: true, currency: 'EGP', created_at: at('2026-01-01') },
  ];
  const custom = (opts.custom ?? []).map((c) => ({ ...c, user_id: c.user_id ?? 'u1' }));
  setCustomCategories(custom);
  const categories: Category[] = [
    ...CATEGORIES,
    { slug: 'loan_out', name_en: 'Loan', name_ar: 'Loan', kind: 'expense', icon: 'x', color: '#000', sort_order: 900 },
    { slug: 'loan_in', name_en: 'Loan paid back', name_ar: 'Loan paid back', kind: 'income', icon: 'x', color: '#000', sort_order: 900 },
    ...custom,
  ];
  const ledger: FakeLedger = createFakeLedger({ accounts, categories });
  const startDay = opts.startDay ?? 1;

  /** An ordinary transaction (capture / SMS / manual), straight into the table. */
  function add(
    type: TxnType,
    amount: number,
    slug: string,
    day: string,
    account: 'Main' | 'CIB' = 'Main',
    extra: Partial<Transaction> = {},
  ): Transaction {
    const row: Transaction = {
      id: `seed-${Math.random().toString(36).slice(2)}`,
      user_id: ledger.user(),
      type,
      amount,
      currency: 'EGP',
      category_slug: slug,
      note: null,
      raw_text: null,
      source: 'sms',
      status: 'confirmed',
      confidence: null,
      account_id: account === 'Main' ? 'acc-main' : 'acc-cib',
      is_internal_transfer: false,
      loan_id: null,
      loan_role: null,
      loan_linked: false,
      loan_original_category: null,
      occurred_at: at(day),
      created_at: at(day),
      ...extra,
    };
    ledger.tables.transactions.push(row);
    return row;
  }

  const rows = () => ledger.myTransactions();
  const confirmedIn = (from: string, to: string) =>
    rows().filter((t) => t.status === 'confirmed' && t.occurred_at >= from && t.occurred_at < to);

  /** Home for a financial month — exactly useMonthSummary's composition. */
  function home(key: MonthKey, o: { includeNotCounted?: boolean; hidden?: Set<string> } = {}) {
    const { from, to } = monthRange(key, startDay);
    const data = confirmedIn(from, to);
    const history = rows().filter((t) => t.status === 'confirmed');
    const gains = gainTransactions(history, { from, to });
    const summary = o.includeNotCounted
      ? summarize(data, o.hidden, NO_EXCLUSIONS)
      : summarize([...data, ...gains], o.hidden);
    const { invested, toPay } = balancesAsOf(history, to);
    const notCounted = notCountedTotals(data, { hidden: o.hidden, gains, invested, toPay });
    return { ...summary, notCounted, data };
  }

  function stats(key: MonthKey, type: TxnType, o: { includeNotCounted?: boolean; category?: string } = {}) {
    const { from, to } = monthRange(key, startDay);
    const data = confirmedIn(from, to);
    const history = rows().filter((t) => t.status === 'confirmed');
    const withGains = o.includeNotCounted ? data : [...data, ...gainTransactions(history, { from, to })];
    return computeStats(withGains, type, startDay, o.category, o.includeNotCounted ? NO_EXCLUSIONS : undefined);
  }

  /** Overall (or one category's) monthly budget spend on `now` — the Budgets screen. */
  function budget(now: Date, category?: string) {
    const cycle = monthlyCycle(now, startDay);
    return budgetSpend(
      rows(),
      category ? { scope: 'category', category_slug: category } : { scope: 'overall', category_slug: null },
      cycle.start,
    );
  }

  function widget(now: Date, hidden?: Set<string>) {
    const key = { year: now.getFullYear(), month: now.getMonth() };
    const { from, to } = monthRange(key, startDay);
    const data = confirmedIn(from, to);
    return buildWidgetSnapshot({ summary: summarize(data, hidden), transactions: data, locale: 'en', now, hidden });
  }

  /** A category-view month tile total. */
  function categoryMonth(slug: string, key: MonthKey, now: Date): number {
    const c = categoryBySlug(slug);
    if (!c) throw new Error(`no category ${slug}`);
    const view = computeYearView({
      txns: rows().filter((t) => t.category_slug === slug && t.status === 'confirmed'),
      category: c,
      year: key.year,
      startDay,
      now,
    });
    return view.months[key.month].total;
  }

  function loans(today: Date) {
    const views = computeLoans(
      ledger.tables.loans.filter((l) => l.user_id === ledger.user()),
      rows(),
      today,
    );
    return { views, ...groupLoans(views), summary: summarizeLoans(views) };
  }

  return { ledger, add, rows, home, stats, budget, widget, categoryMonth, loans, startDay };
}

export type World = ReturnType<typeof makeWorld>;

export const DEC: MonthKey = { year: 2026, month: 11 };
export const NOV: MonthKey = { year: 2026, month: 10 };
export const JAN: MonthKey = { year: 2027, month: 0 };
