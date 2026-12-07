/**
 * Lent money — the blind scenarios (docs/specs/2026-12-07-lent-money-scenarios.md),
 * one test per scenario, named after its number. Where a scenario's wording
 * was overridden by the spec's "Decisions on the blind scenarios' spec gaps",
 * the test follows the decision and says so ("DECISION n").
 *
 * Runs the REAL loans api against an in-memory ledger that mirrors the
 * database (RLS, default-account trigger, the 0027 loan guard and
 * delete_loan()), and reads every figure through the REAL total functions.
 */
import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import * as fs from 'fs';
import * as path from 'path';
import type { FakeLedger } from '../testing/fakeLedger';

let mockLedger: FakeLedger;
jest.mock('@/src/lib/supabase', () => ({
  get supabase() {
    return mockLedger.client;
  },
}));

const mockPush = jest.fn();
const mockBack = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => {
  const React = require('react');
  return {
    useRouter: () => ({ push: mockPush, back: mockBack }),
    router: { push: (...a: unknown[]) => mockPush(...a) },
    useLocalSearchParams: () => mockParams,
    useFocusEffect: (cb: () => void) => React.useEffect(cb, [cb]),
  };
});

jest.mock('@/src/features/auth/SessionProvider', () => ({
  useSession: () => ({ profile: { locale: 'en' } }),
}));

import {
  deleteLoan,
  forgiveLoan,
  lendFromPayment,
  lendMoney,
  recordRepayment,
  removeRepayment,
  repayFromPayment,
  updateLoan,
  listLoans,
  LoanRuleError,
} from '../api';
import { computeLoan, linkCandidates, loanTag, parseAmountCents, toCents, type LoanView } from '../math';
import { errorText, metaLine, tagLabel, tagTone, loanTxnLabel } from '../labels';
import { makeWorld, at, dayDate, DEC, NOV, JAN, type World } from '../testing/world';
import { computeProgress } from '../../budgets/progress';
import { computeStats } from '../../stats/statsCompute';
import { computeMonthDays } from '../../categoryView/compute';
import { formatMoneyCompact } from '../../../lib/money';
import { hiddenFromLists, isLoanMoney } from '../../../lib/loanMoney';
import { categoryBySlug, expenseCategories, excludedFromTotalsSlugs, setCustomCategories, SYSTEM_CATEGORIES } from '../../../lib/categories';
import { withoutLoanMoney } from '../../../../supabase/functions/_shared/loanMoney';
import { monthlyCycle } from '../../budgets/cycles';
import { currentMonthKey } from '../../dashboard/monthRange';
import { OwedToYouRowView } from '../OwedToYouRow';
import { ForgiveSheet, LendSheet, RepaySheet } from '../LoanSheets';
import { EditTransactionSheet } from '../../transactions/EditTransactionSheet';
import { toggleAmountsHidden, getAmountsHidden } from '../../privacy/amountVisibility';
import { clearLoanNames } from '../loanNames';
import LoansScreen from '../../../../app/loans/index';
import LoanScreen from '../../../../app/loans/[id]';
import type { Budget } from '../../budgets/types';
import type { Category, Transaction } from '../../../types';

const SYSTEM = new Set(SYSTEM_CATEGORIES.map((c) => c.slug));
const ACC = { Main: 'acc-main', CIB: 'acc-cib' } as const;

let w: World;

function setToday(day: string, hh = 12, mm = 0) {
  jest.setSystemTime(dayDate(day, hh));
  if (mm) jest.setSystemTime(new Date(at(day, hh, mm)));
}
const now = () => new Date();

async function lend(name: string, amount: number, day: string, account: 'Main' | 'CIB' = 'Main', dueDate: string | null = null) {
  return lendMoney({ name, dueDate, note: null, amount, occurredAt: at(day), accountId: ACC[account], today: now() });
}
async function repay(loanId: string, amount: number, day: string, account: 'Main' | 'CIB' = 'Main') {
  return recordRepayment({ loanId, amount, occurredAt: at(day), accountId: ACC[account], today: now() });
}
async function forgive(loanId: string, day: string, slug = 'other_expense', hh = 12, mm = 0) {
  return forgiveLoan({ loanId, categorySlug: slug, occurredAt: at(day, hh, mm), today: now() });
}
function view(id: string, today = now()): LoanView {
  const v = w.loans(today).views.find((x) => x.loan.id === id);
  if (!v) throw new Error('no loan');
  return v;
}
const bal = () => w.ledger.balances();
const loanRows = () => w.rows().filter((t) => t.loan_id != null);
async function refused(p: Promise<unknown>, code?: string) {
  let err: unknown = null;
  try {
    await p;
  } catch (e) {
    err = e;
  }
  expect(err).toBeTruthy();
  if (code) expect(err).toEqual(expect.objectContaining({ code }));
}

const GAMEYA: Category = {
  slug: 'c_gameya', name_en: 'Gameya', name_ar: 'Gameya', kind: 'expense', icon: 'x', color: '#111111',
  sort_order: 1000, user_id: 'u1', exclude_from_totals: true, count_gain: true,
};
const TRANSFERS_OUT: Category = {
  slug: 'c_transfers', name_en: 'Transfers out', name_ar: 'Transfers out', kind: 'expense', icon: 'x',
  color: '#222222', sort_order: 1001, user_id: 'u1',
};

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask', 'setTimeout', 'setInterval'] });
  setToday('2026-12-07');
  w = makeWorld({ custom: [GAMEYA, TRANSFERS_OUT] });
  mockLedger = w.ledger;
  mockPush.mockReset();
  mockBack.mockReset();
  clearLoanNames();
});
afterEach(() => {
  jest.useRealTimers();
  if (getAmountsHidden()) toggleAmountsHidden();
});

// ===========================================================================
// A. Lending
// ===========================================================================
describe('A. Lending', () => {
  it('scenario 1 — lending moves the balance, not the totals', async () => {
    await lend('Omar', 3000, '2026-12-07');
    expect(bal()).toMatchObject({ Main: 7000, CIB: 5000 });
    expect(w.ledger.netWorth()).toBe(12000);
    const home = w.home(DEC);
    expect(home.expense).toBe(0);
    expect(home.expenseByCategory).toEqual([]);
    const widget = w.widget(now());
    expect(widget.spent).toBe(formatMoneyCompact(0));
    expect(widget.today).toBe(formatMoneyCompact(0));
    const { summary, open } = w.loans(now());
    expect(summary).toMatchObject({ owed: 3000, paidBack: 0, openCount: 1, closedCount: 0 });
    const v = open[0];
    expect(v.loan.name).toBe('Omar');
    expect(tagLabel(v.tag, 'en', now())).toBe('No due date');
    expect(v.owedC).toBe(300000);
    expect(v.lentC).toBe(300000);
    expect(v.paidPct).toBe(0);
    expect(metaLine(v.lentDay, 'Main', 'en', now())).toBe('Lent 7 Dec · from Main');
    expect(v.open).toBe(true); // "Got money back" is offered on open cards
  });

  it('scenario 2 — the default account is preselected', async () => {
    w.ledger.tables.accounts.forEach((a) => (a.is_default = a.id === 'acc-cib'));
    const accounts = w.ledger.tables.accounts
      .filter((a) => a.user_id === 'u1')
      .map((a) => ({ ...a, balance: a.opening_balance }));
    const onSaved = jest.fn();
    const r = render(<LendSheet visible accounts={accounts} locale="en" onClose={jest.fn()} onSaved={onSaved} />);
    expect(r.getByTestId('lend-when')).toBeTruthy(); // date field (defaults to now)
    fireEvent.changeText(r.getByTestId('lend-name'), 'Omar');
    fireEvent.changeText(r.getByTestId('lend-amount'), '500');
    await act(async () => {
      fireEvent.press(r.getByTestId('lend-save'));
    });
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(bal()).toMatchObject({ CIB: 4500, Main: 10000 });
  });

  it('scenario 3 — the amount must be greater than 0', async () => {
    await refused(lend('Omar', 0, '2026-12-07'), 'amountNotPositive');
    await refused(lend('Omar', -5, '2026-12-07'), 'amountNotPositive');
    expect(parseAmountCents('')).toEqual({ error: 'amountInvalid' });
    expect(parseAmountCents('0')).toEqual({ error: 'amountNotPositive' });
    expect(w.rows()).toHaveLength(0);
    expect(w.ledger.tables.loans).toHaveLength(0);
    expect(bal().Main).toBe(10000);
  });

  it('scenario 4 — friend name limits (trimmed first — DECISION 1)', async () => {
    await refused(lend('', 10, '2026-12-07'), 'nameRequired');
    await refused(lend('   ', 10, '2026-12-07'), 'nameRequired');
    await refused(lend('x'.repeat(41), 10, '2026-12-07'), 'nameTooLong');
    await lend('x'.repeat(40), 10, '2026-12-07');
    await lend('A', 10, '2026-12-07');
    await lend('  Omar  ', 10, '2026-12-07');
    expect(w.ledger.tables.loans.map((l) => l.name)).toEqual(['x'.repeat(40), 'A', 'Omar']);
  });

  it('scenario 5 — lending more to the same friend is a second card', async () => {
    const l1 = await lend('Omar', 3000, '2026-12-01');
    const l2 = await lend('Omar', 1000, '2026-12-07', 'CIB');
    const { open, summary } = w.loans(now());
    expect(open.map((v) => v.loan.name)).toEqual(['Omar', 'Omar']);
    expect(summary.owed).toBe(4000);
    expect(bal()).toMatchObject({ Main: 7000, CIB: 4000 });
    await repay(l2.id, 1000, '2026-12-07');
    expect(view(l1.id).owedC).toBe(300000);
    expect(view(l2.id).open).toBe(false);
  });

  it('scenario 6 — lending with a due date (meta line always "from <account>" — DECISION 2)', async () => {
    const l = await lend('Sara', 2000, '2026-12-07', 'Main', '2026-12-31');
    const v = view(l.id);
    expect(metaLine(v.lentDay, 'Main', 'en', now())).toBe('Lent 7 Dec · from Main');
    expect(tagLabel(v.tag, 'en', now())).toBe('Due 31 Dec');
    expect(tagTone(v.tag)).toBe('neutral');
  });

  it('scenario 7 — a due date before the lend date is refused (DECISION 3)', async () => {
    await refused(lend('Omar', 100, '2026-12-07', 'Main', '2026-12-01'), 'dueBeforeLend');
    expect(w.ledger.tables.loans).toHaveLength(0);
    expect(w.rows()).toHaveLength(0);
  });

  it('scenario 8 — a past lend lands in its own month and counts nowhere; a future lend is refused', async () => {
    const l = await lend('Omar', 800, '2026-11-20');
    expect(bal().Main).toBe(9200);
    expect(w.home(NOV).expense).toBe(0);
    expect(w.home(DEC).expense).toBe(0);
    const row = loanRows()[0];
    expect(row.occurred_at).toBe(at('2026-11-20'));
    expect(hiddenFromLists(row)).toBe(false);
    expect(loanTxnLabel(row, 'Omar', 'en')).toBe('Loan to Omar');
    expect(row.loan_id).toBe(l.id);
    await refused(lend('Omar', 800, '2026-12-20'), 'futureDate');
  });
});

// ===========================================================================
// B. Loans never count as spending or income
// ===========================================================================
describe('B. Never spending or income', () => {
  async function fixture() {
    w.add('expense', 1000, 'food', '2026-12-02');
    w.add('income', 20000, 'salary', '2026-12-01');
    const l = await lend('Omar', 3000, '2026-12-01');
    await repay(l.id, 1000, '2026-12-05', 'CIB');
    expect(bal()).toMatchObject({ Main: 26000, CIB: 6000 });
    return l;
  }

  it('scenario 9 — Home totals and breakdown', async () => {
    await fixture();
    const home = w.home(DEC);
    expect(home.expense).toBe(1000);
    expect(home.income).toBe(20000);
    expect(home.expenseByCategory.map((c) => c.slug)).toEqual(['food']);
    expect(home.incomeByCategory.map((c) => c.slug)).toEqual(['salary']);
    const recent = home.data.filter((t) => !hiddenFromLists(t));
    expect(recent.filter((t) => t.loan_id).map((t) => loanTxnLabel(t, 'Omar', 'en')).sort()).toEqual([
      'Loan to Omar',
      'Paid back by Omar',
    ]);
  });

  it('scenario 10 — "Include not-counted" on changes nothing for loans', async () => {
    await fixture();
    w.add('expense', 500, GAMEYA.slug, '2026-12-03');
    expect(w.home(DEC).notCounted).not.toBeNull(); // the switch is visible
    const on = w.home(DEC, { includeNotCounted: true });
    expect(on.expense).toBe(1500);
    expect(on.income).toBe(20000);
    expect(w.stats(DEC, 'expense', { includeNotCounted: true }).total).toBe(1500);
    expect(w.stats(DEC, 'income', { includeNotCounted: true }).total).toBe(20000);
  });

  it('scenario 11 — loans alone do not make the switch or the "Not counted" card appear', async () => {
    await fixture();
    expect(w.home(DEC).notCounted).toBeNull();
  });

  it('scenario 12 — Statistics', async () => {
    await fixture();
    const e = w.stats(DEC, 'expense');
    expect(e).toMatchObject({ total: 1000, count: 1, avgPerTxn: 1000 });
    expect(e.biggest?.amount).toBe(1000);
    const i = w.stats(DEC, 'income');
    expect(i).toMatchObject({ total: 20000, count: 1 });
    expect(i.biggest?.amount).toBe(20000);
    await lend('Ali', 900, '2026-11-15'); // a month with only loan items
    const all = computeStats(w.rows(), 'expense', 1);
    expect(all.months).toBe(1);
    expect(all.avgPerMonth).toBe(1000);
  });

  it('scenario 13 — budgets and budget alerts ignore loans', async () => {
    await fixture();
    const b: Budget = { id: 'b', user_id: 'u1', scope: 'overall', category_slug: null, period: 'monthly', amount: 3500, warn_pct: 80, created_at: at('2026-12-01') } as Budget;
    const p = computeProgress(b, w.budget(now()));
    expect(p.spent).toBe(1000);
    expect(p.tone).toBe('ok');
    expect(p.remaining).toBe(2500);
    // The server reads the same rows and drops loan money with the shared rule.
    const cycle = monthlyCycle(now(), 1);
    const serverRows = withoutLoanMoney(
      w.rows().filter((t) => t.type === 'expense' && new Date(t.occurred_at) >= cycle.start),
    );
    expect(serverRows.reduce((s, t) => s + t.amount, 0)).toBe(1000);
    expect(expenseCategories().some((c) => SYSTEM.has(c.slug))).toBe(false);
  });

  it('scenario 14 — the widget', async () => {
    await fixture();
    setToday('2026-12-05');
    const snap = w.widget(now());
    expect(snap.spent).toBe(formatMoneyCompact(1000));
    expect(snap.today).toBe(formatMoneyCompact(0));
    expect(snap.categories.map((c) => c.label)).toEqual(['Food & Drink']);
  });

  it('scenario 15 — the category view shows nothing from loans', async () => {
    await fixture();
    expect(w.categoryMonth('loan_out', DEC, now())).toBe(0);
    expect(w.categoryMonth('loan_in', DEC, now())).toBe(0);
    expect(w.categoryMonth('other_expense', DEC, now())).toBe(0);
  });

  it('scenario 16 — spending insights ignore loans', async () => {
    for (const d of ['2026-12-01', '2026-12-03', '2026-12-05']) await lend('Omar', 5000 / 5, d);
    const rows = w.rows().filter((t) => t.type === 'expense');
    expect(rows).toHaveLength(3);
    expect(withoutLoanMoney(rows)).toHaveLength(0); // nothing reaches the spike/frequency maths
  });
});

// ===========================================================================
// C. Repayments
// ===========================================================================
describe('C. Repayments', () => {
  let loanId: string;
  beforeEach(async () => {
    loanId = (await lend('Omar', 3000, '2026-12-01')).id;
    expect(bal().Main).toBe(7000);
  });

  it('scenario 17 — partial repayments, as many as needed', async () => {
    await repay(loanId, 1000, '2026-12-03', 'CIB');
    await repay(loanId, 500, '2026-12-05', 'Main');
    expect(bal()).toMatchObject({ CIB: 6000, Main: 7500 });
    expect(w.ledger.netWorth()).toBe(13500);
    const v = view(loanId);
    expect(v.owedC).toBe(150000);
    expect(v.paidPct).toBe(50);
    expect(w.loans(now()).summary).toMatchObject({ owed: 1500, paidBack: 1500 });
    expect(v.lend?.occurred_at).toBe(at('2026-12-01'));
    expect(v.repayments.map((r) => [r.amount, r.occurred_at, r.account_id])).toEqual([
      [1000, at('2026-12-03'), 'acc-cib'],
      [500, at('2026-12-05'), 'acc-main'],
    ]);
    expect(v.open).toBe(true);
  });

  it('scenario 18 — the exact final repayment closes the loan', async () => {
    await repay(loanId, 1500, '2026-12-05');
    await repay(loanId, 1500, '2026-12-07');
    const v = view(loanId);
    expect(v.owedC).toBe(0);
    expect(tagLabel(v.tag, 'en', now())).toBe('Paid back');
    expect(w.loans(now()).summary).toMatchObject({ openCount: 0, closedCount: 1 });
    expect(v.paidPct).toBe(100);
    expect(v.open).toBe(false); // no "Got money back"
  });

  it('scenario 19 — over-repayment is refused, nothing saved', async () => {
    await repay(loanId, 1500, '2026-12-05');
    const before = bal();
    await refused(repay(loanId, 1500.01, '2026-12-07'), 'overOwed');
    expect(loanRows().filter((t) => t.loan_role === 'repay')).toHaveLength(1);
    expect(bal()).toEqual(before);
    expect(view(loanId).owedC).toBe(150000);
  });

  it('scenario 20 — a repayment must be greater than 0', async () => {
    await refused(repay(loanId, 0, '2026-12-05'));
    expect(parseAmountCents('')).toEqual({ error: 'amountInvalid' });
    await repay(loanId, 1500, '2026-12-05');
    await repay(loanId, 0.01, '2026-12-06');
    expect(view(loanId).owedC).toBe(149999);
  });

  it('scenario 21 — repaying a closed loan is impossible by any route', async () => {
    await repay(loanId, 3000, '2026-12-05');
    const before = bal();
    await refused(repay(loanId, 1, '2026-12-06'), 'closed');
    // A retried raw request that skips the app's check is refused by the database guard.
    const { error } = await w.ledger.client.from('transactions').insert({
      type: 'income', amount: 1, category_slug: 'loan_in', source: 'text', loan_id: loanId, loan_role: 'repay',
    });
    expect(error?.message).toContain('loan_overpaid');
    expect(bal()).toEqual(before);
  });

  it('scenario 22 — a double-tapped Save records one repayment', async () => {
    await repay(loanId, 1000, '2026-12-03');
    const results = await Promise.allSettled([
      repay(loanId, 2000, '2026-12-05'),
      repay(loanId, 2000, '2026-12-05'),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(loanRows().filter((t) => t.loan_role === 'repay')).toHaveLength(2);
    expect(view(loanId).owedC).toBe(0);
    // The sheet also refuses a second press while saving (busy), so normally only one request goes out.
  });

  it('scenario 23 — a repayment dated before the lend date is refused (DECISION 5)', async () => {
    await refused(repay(loanId, 100, '2026-11-28'), 'beforeLend');
    await refused(repay(loanId, 100, '2026-12-09'), 'futureDate');
  });

  it('scenario 24 — link an existing confirmed income as a repayment', async () => {
    const income = w.add('income', 1000, 'transfer_in', '2026-12-04', 'CIB');
    expect(w.home(DEC).income).toBe(1000);
    expect(bal().CIB).toBe(6000);
    const big = w.add('income', 3500, 'transfer_in', '2026-12-04', 'CIB');
    await refused(repayFromPayment({ loanId, txn: big, today: now() }), 'overOwed');
    const count = w.rows().length;
    await repayFromPayment({ loanId, txn: income, today: now() });
    expect(w.rows()).toHaveLength(count);
    expect(bal().CIB).toBe(9500); // 5000 + 1000 + 3500 (the refused one stays an ordinary income)
    expect(view(loanId).owedC).toBe(200000);
    expect(w.home(DEC).income).toBe(3500); // the linked 1000 left Income
    const linked = w.rows().find((t) => t.id === income.id)!;
    expect(loanTxnLabel(linked, 'Omar', 'en')).toBe('Paid back by Omar');
  });
});

// ===========================================================================
// D. Linking an existing payment as the loan
// ===========================================================================
describe('D. Linking', () => {
  it('scenario 25 — the linked payment becomes the loan, no double deduction', async () => {
    const pay = w.add('expense', 2500, 'other_expense', '2026-12-03', 'CIB');
    expect(bal().CIB).toBe(2500);
    expect(w.home(DEC).expense).toBe(2500);
    const budgetBefore = w.budget(now());
    const loan = await lendFromPayment({ name: 'Ali', dueDate: null, note: null, txn: pay, today: now() });
    expect(bal().CIB).toBe(2500);
    expect(w.home(DEC).expense).toBe(0);
    expect(budgetBefore - w.budget(now())).toBe(2500);
    const v = view(loan.id);
    expect(v.lentC).toBe(250000);
    expect(v.lentDay).toBe('2026-12-03');
    expect(v.lend?.account_id).toBe('acc-cib');
  });

  it('scenario 26 — pending payments ARE offered, and linking one confirms it (DECISION 2026-12-08)', async () => {
    const p = w.add('expense', 700, 'food', '2026-12-05', 'Main', { status: 'pending', raw_text: 'CIB: EGP 700 debited' });
    expect(linkCandidates(w.rows(), 'expense', now(), excludedFromTotalsSlugs(), SYSTEM).map((t) => t.id)).toContain(p.id);
    await lendFromPayment({ name: 'Ali', dueDate: null, note: null, txn: p, today: now() });
    const row = w.rows().find((t) => t.id === p.id)!;
    expect(row).toMatchObject({ status: 'confirmed', raw_text: null, loan_role: 'lend', loan_linked: true });
  });

  it('scenario 27 — a payment already linked is not offered twice; a forced attempt is refused', async () => {
    const pay = w.add('expense', 2500, 'other_expense', '2026-12-03', 'CIB');
    await lendFromPayment({ name: 'Ali', dueDate: null, note: null, txn: pay, today: now() });
    expect(linkCandidates(w.rows(), 'expense', now(), excludedFromTotalsSlugs(), SYSTEM)).toHaveLength(0);
    // A stale copy of the row (loan_id still null) forced through:
    await refused(lendFromPayment({ name: 'Mona', dueDate: null, note: null, txn: pay, today: now() }), 'linkNotAllowed');
    expect(w.ledger.tables.loans.map((l) => l.name)).toEqual(['Ali']);
  });

  it('scenario 28 — linking a past-month payment changes that month (DECISION 8)', async () => {
    const pay = w.add('expense', 2500, 'other_expense', '2026-11-15', 'CIB');
    w.add('expense', 1500, 'food', '2026-11-10');
    expect(w.home(NOV).expense).toBe(4000);
    await lendFromPayment({ name: 'Ali', dueDate: null, note: null, txn: pay, today: now() });
    expect(w.home(NOV).expense).toBe(1500);
    expect(w.stats(NOV, 'expense').total).toBe(1500);
    expect(w.categoryMonth('other_expense', NOV, now())).toBe(0);
  });

  it('scenario 29 — a linked payment remembers its original category', async () => {
    const pay = w.add('expense', 2500, TRANSFERS_OUT.slug, '2026-12-03', 'CIB');
    const loan = await lendFromPayment({ name: 'Ali', dueDate: null, note: null, txn: pay, today: now() });
    const linked = w.rows().find((t) => t.id === pay.id)!;
    expect(loanTxnLabel(linked, 'Ali', 'en')).toBe('Loan to Ali');
    expect(w.categoryMonth(TRANSFERS_OUT.slug, DEC, now())).toBe(0);
    expect(w.home(DEC).expenseByCategory).toEqual([]);
    await deleteLoan(loan.id);
    const back = w.rows().find((t) => t.id === pay.id)!;
    expect(back).toMatchObject({ category_slug: TRANSFERS_OUT.slug, amount: 2500, occurred_at: at('2026-12-03'), account_id: 'acc-cib', loan_id: null });
    expect(w.categoryMonth(TRANSFERS_OUT.slug, DEC, now())).toBe(2500);
  });
});

// ===========================================================================
// E. Forgiveness
// ===========================================================================
describe('E. Forgiveness', () => {
  let loanId: string;
  const overall: Budget = { id: 'b', user_id: 'u1', scope: 'overall', category_slug: null, period: 'monthly', amount: 5000, warn_pct: 80, created_at: at('2026-12-01') } as Budget;
  beforeEach(async () => {
    loanId = (await lend('Omar', 3000, '2026-12-01')).id;
    await repay(loanId, 1000, '2026-12-05', 'CIB');
    // The fixture's E£ 3,500.00 of December spending (paid from CIB here so
    // Main stays at the fixture's 7,000).
    w.add('expense', 3500, 'food', '2026-12-02', 'CIB');
  });

  it('scenario 30 — forgive the rest: spending, no balance change', async () => {
    setToday('2026-12-10');
    const before = bal();
    const nw = w.ledger.netWorth();
    await forgive(loanId, '2026-12-10');
    const v = view(loanId);
    expect(v.open).toBe(false);
    expect(tagLabel(v.tag, 'en', now())).toBe('Forgiven');
    expect(v.owedC).toBe(0);
    expect(bal()).toEqual(before);
    expect(w.ledger.netWorth()).toBe(nw);
    const home = w.home(DEC);
    expect(home.expense).toBe(5500);
    expect(home.expenseByCategory.find((c) => c.slug === 'other_expense')?.total).toBe(2000);
    const f = w.rows().find((t) => t.loan_role === 'forgive')!;
    expect(f.occurred_at).toBe(at('2026-12-10'));
    expect(loanTxnLabel(f, 'Omar', 'en')).toBe('Forgiven — Omar');
    const p = computeProgress(overall, w.budget(now()));
    expect(p.tone).toBe('over');
    expect(p.spent - overall.amount).toBe(500);
    // The server keeps the forgiveness row (it IS spending) → "exceeded".
    expect(withoutLoanMoney(w.rows().filter((t) => t.type === 'expense')).map((t) => t.loan_role ?? 'none').sort()).toEqual(['forgive', 'none']);
  });

  it('scenario 31 — forgive asks first; cancel does nothing', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const r = render(<ForgiveSheet visible view={view(loanId)} locale="en" onClose={jest.fn()} onSaved={jest.fn()} />);
    fireEvent.press(r.getByTestId('forgive-save'));
    expect(alert).toHaveBeenCalledTimes(1);
    const buttons = alert.mock.calls[0][2]!;
    expect(buttons[0]).toMatchObject({ style: 'cancel' });
    buttons[0].onPress?.(); // Cancel
    await act(async () => {});
    expect(view(loanId).owedC).toBe(200000);
    expect(w.rows().some((t) => t.loan_role === 'forgive')).toBe(false);
    alert.mockRestore();
  });

  it('scenario 32 — the chosen category', async () => {
    setToday('2026-12-10');
    const otherBefore = w.categoryMonth('other_expense', DEC, now());
    await forgive(loanId, '2026-12-10', 'food');
    expect(w.home(DEC).expenseByCategory.find((c) => c.slug === 'food')?.total).toBe(5500);
    expect(w.categoryMonth('other_expense', DEC, now())).toBe(otherBefore);
    expect(w.budget(now(), 'food')).toBe(5500);
    expect(w.categoryMonth('food', DEC, now())).toBe(5500);
    const days = computeMonthDays({ txns: w.rows().filter((t) => t.category_slug === 'food'), category: categoryBySlug('food')!, key: DEC, startDay: 1, now: now() });
    expect(days.days.find((d) => d.dateKey === '2026-12-10')?.total).toBe(2000);
  });

  it('scenario 33 — forgiveness lands in the month it was forgiven', async () => {
    w = makeWorld();
    mockLedger = w.ledger;
    setToday('2026-12-02');
    const id = (await lend('Omar', 3000, '2026-11-20')).id;
    await repay(id, 1000, '2026-11-25');
    const nov = w.home(NOV).expense;
    await forgive(id, '2026-12-02');
    expect(w.home(NOV).expense).toBe(nov);
    expect(w.home(DEC).expense).toBe(2000);
    expect(w.rows().find((t) => t.loan_role === 'forgive')?.occurred_at).toBe(at('2026-12-02'));
  });

  it('scenario 34 — forgiving a loan with nothing repaid', async () => {
    const id = (await lend('Mona', 750.5, '2026-12-03')).id;
    const paidBefore = w.loans(now()).summary.paidBack;
    const amount = await forgive(id, '2026-12-07');
    expect(amount).toBe(750.5);
    expect(view(id).owedC).toBe(0);
    expect(w.loans(now()).summary.paidBack).toBe(paidBefore);
  });

  it('scenario 35 — a second forgive does nothing; a paid-back loan cannot be forgiven', async () => {
    await forgive(loanId, '2026-12-07');
    const spent = w.home(DEC).expense;
    await refused(forgive(loanId, '2026-12-07'), 'closed');
    const { error } = await w.ledger.client.from('transactions').insert([
      { type: 'expense', amount: 2000, category_slug: 'other_expense', source: 'text', loan_id: loanId, loan_role: 'forgive' },
      { type: 'income', amount: 2000, category_slug: 'loan_in', source: 'text', loan_id: loanId, loan_role: 'forgive_offset' },
    ]);
    expect(error?.message).toContain('loan_already_forgiven');
    expect(w.home(DEC).expense).toBe(spent);
    const paid = (await lend('Sara', 100, '2026-12-03')).id;
    await repay(paid, 100, '2026-12-04');
    await refused(forgive(paid, '2026-12-07'), 'closed');
    expect(view(paid).open).toBe(false); // the screen hides Forgive on closed loans
  });

  it('scenario 36 — forgiveness hidden from Home but counted elsewhere', async () => {
    await forgive(loanId, '2026-12-07');
    const hidden = new Set(['other_expense']);
    expect(w.home(DEC, { hidden }).expense).toBe(3500);
    expect(w.widget(now(), hidden).spent).toBe(formatMoneyCompact(3500));
    expect(w.stats(DEC, 'expense').total).toBe(5500);
    expect(w.budget(now())).toBe(5500);
  });

  it('scenario 37 — forgiveness is never "not counted"', async () => {
    await forgive(loanId, '2026-12-07');
    expect(w.home(DEC).expense).toBe(5500);
    expect(w.home(DEC, { includeNotCounted: true }).expense).toBe(5500);
  });
});

// ===========================================================================
// F. Deleting and editing
// ===========================================================================
describe('F. Deleting and editing', () => {
  it('scenario 38 — deleting a loan with created records only', async () => {
    const l = await lend('Omar', 3000, '2026-12-01');
    await repay(l.id, 1000, '2026-12-05', 'CIB');
    const owedBefore = w.loans(now()).summary.owed;
    await deleteLoan(l.id);
    expect(bal()).toMatchObject({ Main: 10000, CIB: 5000 });
    expect(w.ledger.netWorth()).toBe(15000);
    expect(w.loans(now()).summary).toMatchObject({ openCount: 0, owed: owedBefore - 2000 });
    expect(loanRows()).toHaveLength(0);
    expect(w.rows()).toHaveLength(0);
  });

  it('scenario 39 — delete asks first; cancel keeps everything', async () => {
    const l = await lend('Omar', 3000, '2026-12-01');
    mockParams = { id: l.id };
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const r = render(<LoanScreen />);
    await waitFor(() => expect(r.getByTestId('loan-action-delete')).toBeTruthy());
    fireEvent.press(r.getByTestId('loan-action-delete'));
    expect(alert).toHaveBeenCalledWith('Delete this loan?', expect.any(String), expect.any(Array));
    alert.mock.calls[0][2]![0].onPress?.();
    await act(async () => {});
    expect(w.ledger.tables.loans).toHaveLength(1);
    expect(loanRows()).toHaveLength(1);
    alert.mockRestore();
  });

  it('scenario 40 — deleting a loan whose money-out was linked', async () => {
    const pay = w.add('expense', 2500, 'other_expense', '2026-12-03', 'CIB');
    const l = await lendFromPayment({ name: 'Ali', dueDate: null, note: null, txn: pay, today: now() });
    await repay(l.id, 500, '2026-12-05', 'Main');
    const spent = w.home(DEC).expense;
    await deleteLoan(l.id);
    expect(w.rows().find((t) => t.id === pay.id)).toMatchObject({
      category_slug: 'other_expense', occurred_at: at('2026-12-03'), account_id: 'acc-cib', amount: 2500, loan_id: null,
    });
    expect(w.home(DEC).expense).toBe(spent + 2500);
    expect(bal()).toMatchObject({ Main: 10000, CIB: 2500 });
  });

  it('scenario 41 — deleting a loan whose repayment was linked', async () => {
    const l = await lend('Omar', 3000, '2026-12-01');
    const inc = w.add('income', 1000, 'transfer_in', '2026-12-04', 'CIB');
    await repayFromPayment({ loanId: l.id, txn: inc, today: now() });
    const income = w.home(DEC).income;
    const cib = bal().CIB;
    await deleteLoan(l.id);
    expect(w.rows().find((t) => t.id === inc.id)?.category_slug).toBe('transfer_in');
    expect(w.home(DEC).income).toBe(income + 1000);
    expect(bal().CIB).toBe(cib);
  });

  it('scenario 42 — deleting a forgiven loan removes its forgiveness spending (DECISION 11)', async () => {
    const l = await lend('Omar', 3000, '2026-12-01');
    await repay(l.id, 1000, '2026-12-05', 'CIB');
    w.add('expense', 3500, 'food', '2026-12-02', 'CIB');
    await forgive(l.id, '2026-12-07');
    expect(w.home(DEC).expense).toBe(5500);
    await deleteLoan(l.id);
    expect(w.home(DEC).expense).toBe(3500);
  });

  it('scenario 43 — linked records restore their original category, or the matching "Other" if it is gone', async () => {
    const pay = w.add('expense', 2500, TRANSFERS_OUT.slug, '2026-12-03', 'CIB');
    const l = await lendFromPayment({ name: 'Ali', dueDate: null, note: null, txn: pay, today: now() });
    await deleteLoan(l.id);
    expect(w.rows().find((t) => t.id === pay.id)?.category_slug).toBe(TRANSFERS_OUT.slug);
    // Again, but the category is deleted while the payment is linked.
    const l2 = await lendFromPayment({ name: 'Ali', dueDate: null, note: null, txn: w.rows().find((t) => t.id === pay.id)!, today: now() });
    w.ledger.tables.categories = w.ledger.tables.categories.filter((c) => c.slug !== TRANSFERS_OUT.slug);
    setCustomCategories([GAMEYA]);
    await deleteLoan(l2.id);
    expect(w.rows().find((t) => t.id === pay.id)?.category_slug).toBe('other_expense');
  });

  it('scenario 44 — edit name, due date and note only; the due date can be cleared (DECISION 12)', async () => {
    const l = await lend('Omar', 3000, '2026-12-01');
    const before = bal();
    await updateLoan(l.id, { name: 'Omar K.', dueDate: '2026-12-20', note: 'rent help' });
    let v = view(l.id);
    expect(v.loan).toMatchObject({ name: 'Omar K.', due_date: '2026-12-20', note: 'rent help' });
    expect(v.lentC).toBe(300000);
    expect(v.lentDay).toBe('2026-12-01');
    expect(v.lend?.account_id).toBe('acc-main');
    expect(bal()).toEqual(before);
    await updateLoan(l.id, { name: 'Omar K.', dueDate: null, note: 'rent help' });
    v = view(l.id);
    expect(tagLabel(v.tag, 'en', now())).toBe('No due date');
    await refused(updateLoan(l.id, { name: 'Omar K.', dueDate: '2026-11-01', note: null }), 'dueBeforeLend');
  });

  it('scenario 45 — a loan row is read-only in the Transactions edit sheet except the note (DECISION 13)', async () => {
    const l = await lend('Omar', 3000, '2026-12-01');
    await repay(l.id, 2500, '2026-12-05');
    const row = loanRows().find((t) => t.loan_role === 'lend')!;
    const onDone = jest.fn();
    const r = render(<EditTransactionSheet transaction={row} locale="en" onDone={onDone} onCancel={jest.fn()} />);
    expect(r.queryByTestId('edit-amount')).toBeNull();
    expect(r.queryByTestId('edit-delete')).toBeNull();
    expect(r.queryByTestId('edit-save')).toBeNull();
    await waitFor(() => expect(r.getByText('Loan to Omar')).toBeTruthy());
    expect(r.getByText('Part of a loan — open loan')).toBeTruthy();
    fireEvent.changeText(r.getByTestId('loan-txn-note'), 'for rent');
    await act(async () => {
      fireEvent.press(r.getByTestId('loan-txn-save'));
    });
    expect(onDone).toHaveBeenCalled();
    expect(w.rows().find((t) => t.id === row.id)).toMatchObject({ note: 'for rent', amount: 3000, type: 'expense' });
    // Even a raw update that drops the amount below what was repaid is refused.
    const { error } = await w.ledger.client.from('transactions').update({ amount: 2000 }).eq('id', row.id);
    expect(error?.message).toContain('loan_overpaid');
    fireEvent.press(r.getByTestId('loan-txn-open-loan'));
    expect(mockPush).toHaveBeenCalledWith(`/loans/${l.id}`);
  });
});

// ===========================================================================
// G. Status tags and ordering
// ===========================================================================
describe('G. Tags and ordering', () => {
  it('scenario 46 — status tags across dates (DECISION 14: "Due today" on the due day)', () => {
    const cases: [string, string, string][] = [
      ['2026-12-01', 'Due 20 Dec', 'neutral'],
      ['2026-12-12', 'Due 20 Dec', 'neutral'],
      ['2026-12-13', 'Due 20 Dec', 'warning'],
      ['2026-12-19', 'Due 20 Dec', 'warning'],
      ['2026-12-20', 'Due today', 'warning'],
      ['2026-12-21', 'Overdue · 1 day', 'danger'],
      ['2027-01-20', 'Overdue · 31 days', 'danger'],
    ];
    for (const [today, label, tone] of cases) {
      const d = dayDate(today);
      const tag = loanTag({ open: true, forgivenC: 0, dueDate: '2026-12-20' }, d);
      expect([today, tagLabel(tag, 'en', new Date('2026-12-01T10:00:00Z')), tagTone(tag)]).toEqual([today, label, tone]);
    }
  });

  it('scenario 47 — Paid back / Forgiven override overdue', async () => {
    setToday('2026-12-01');
    const a = (await lend('A', 100, '2026-12-01', 'Main', '2026-12-05')).id;
    const b = (await lend('B', 100, '2026-12-01', 'Main', '2026-12-05')).id;
    setToday('2026-12-15');
    expect(w.loans(now()).summary.overdueCount).toBe(2);
    await repay(a, 100, '2026-12-15');
    await forgive(b, '2026-12-15');
    expect(tagLabel(view(a).tag, 'en', now())).toBe('Paid back');
    expect(tagLabel(view(b).tag, 'en', now())).toBe('Forgiven');
    expect(w.loans(now()).summary.overdueCount).toBe(0);
  });

  async function sixOpen() {
    setToday('2026-12-01');
    const ids: Record<string, string> = {};
    ids.F = (await lend('F', 10, '2026-12-01')).id; // re-dated below
    ids.A = (await lend('A', 10, '2026-12-01', 'Main', '2026-12-09')).id;
    ids.D = (await lend('D', 10, '2026-12-01', 'Main', '2027-01-05')).id;
    ids.B = (await lend('B', 10, '2026-12-01', 'Main', '2026-12-20')).id;
    ids.C = (await lend('C', 10, '2026-12-01', 'Main', '2026-12-23')).id;
    setToday('2026-12-21');
    ids.E = (await lend('E', 10, '2026-12-02')).id;
    w.ledger.tables.transactions.find((t) => t.loan_id === ids.F)!.occurred_at = at('2026-12-10');
    return ids;
  }

  it('scenario 48 — open ordering (DECISION 15 for ties)', async () => {
    await sixOpen();
    expect(w.loans(now()).open.map((v) => v.loan.name)).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
    // Ties: same due date → older lend first; same lend day, no due → created first.
    const g = (await lend('G', 10, '2026-11-30', 'Main', '2026-12-23')).id;
    const h = (await lend('H', 10, '2026-12-02')).id;
    const order = w.loans(now()).open.map((v) => v.loan.name);
    expect(order.indexOf('G')).toBe(order.indexOf('C') - 1);
    expect(order.indexOf('H')).toBe(order.indexOf('E') + 1);
    expect(g && h).toBeTruthy();
  });

  async function threeClosed() {
    setToday('2026-12-01');
    const g = (await lend('G', 10, '2026-12-01')).id;
    const h = (await lend('H', 10, '2026-12-01')).id;
    const i = (await lend('I', 10, '2026-12-01')).id;
    setToday('2026-12-20');
    await repay(g, 10, '2026-12-15');
    await forgive(h, '2026-12-18');
    await repay(i, 10, '2026-12-03'); // recorded last, dated earliest
    return { g, h, i };
  }

  it('scenario 49 — closed ordering by close date (DECISION 16)', async () => {
    await threeClosed();
    expect(w.loans(now()).closed.map((v) => v.loan.name)).toEqual(['H', 'G', 'I']);
  });

  it('scenario 50 — Open / Closed counts', async () => {
    const ids = await sixOpen();
    await threeClosed();
    setToday('2026-12-21');
    expect(w.loans(now()).summary).toMatchObject({ openCount: 6, closedCount: 3 });
    await repay(ids.B, 10, '2026-12-21');
    expect(w.loans(now()).summary).toMatchObject({ openCount: 5, closedCount: 4 });
  });
});

// ===========================================================================
// H. Headers and Home "Owed to you"
// ===========================================================================
describe('H. Headers and Home', () => {
  it('scenario 51 — header maths ("Paid back" is all-time — DECISION 17)', async () => {
    const l1 = (await lend('One', 3000, '2026-12-01')).id;
    const l2 = (await lend('Two', 500, '2026-12-01')).id;
    const l3 = (await lend('Three', 2000, '2026-12-01')).id;
    await repay(l1, 1000, '2026-12-02');
    await repay(l2, 500, '2026-12-02');
    await repay(l3, 400, '2026-12-02');
    await forgive(l3, '2026-12-03');
    expect(w.loans(now()).summary).toMatchObject({ owed: 2000, paidBack: 1900 });
  });

  it('scenario 52 — the Home row (DECISION 18)', async () => {
    const base = { paidBack: 0, openCount: 0, closedCount: 0 };
    let r = render(<OwedToYouRowView summary={{ ...base, owed: 0, overdueCount: 0 }} locale="en" />);
    expect(r.queryByTestId('home-owed-to-you')).toBeNull();
    // only closed loans → still nothing owed
    const paid = (await lend('P', 100, '2026-12-01')).id;
    await repay(paid, 100, '2026-12-02');
    expect(w.loans(now()).summary.owed).toBe(0);

    const a = (await lend('Omar', 2000, '2026-12-01')).id;
    r = render(<OwedToYouRowView summary={w.loans(now()).summary} locale="en" />);
    expect(r.getByText('Owed to you')).toBeTruthy();
    expect(r.queryByTestId('home-owed-overdue')).toBeNull();

    await lend('Sara', 1000, '2026-12-01', 'Main', '2026-12-03');
    const s = w.loans(now()).summary;
    expect(s).toMatchObject({ owed: 3000, overdueCount: 1 });
    r = render(<OwedToYouRowView summary={s} locale="en" />);
    expect(r.getByText('1 overdue')).toBeTruthy();
    fireEvent.press(r.getByTestId('home-owed-to-you'));
    expect(mockPush).toHaveBeenCalledWith('/loans');

    // Hide amounts: the total is masked, the overdue count still shows.
    act(() => toggleAmountsHidden());
    r = render(<OwedToYouRowView summary={s} locale="en" />);
    expect(r.queryByText(/3,000/)).toBeNull();
    expect(r.getByText('1 overdue')).toBeTruthy();
    // Current state: the same summary whatever Home month is shown (no month input).
    expect(a).toBeTruthy();
  });

  it('scenario 53 — Settings → "Lent money" opens Loans, with an empty state when there are none', async () => {
    // The Settings row itself: app/(tabs)/__tests__/settings.test.tsx ("scenario 53").
    const r = render(<LoansScreen />);
    await waitFor(() => expect(r.getByText('No loans yet')).toBeTruthy());
    expect(r.getByTestId('loans-lend')).toBeTruthy();
  });
});

// ===========================================================================
// I. Arithmetic, pending, privacy
// ===========================================================================
describe('I. Arithmetic, pending, privacy', () => {
  it('scenario 54 — whole-piastre arithmetic', async () => {
    const a = (await lend('A', 0.3, '2026-12-01')).id;
    await repay(a, 0.1, '2026-12-02');
    await repay(a, 0.2, '2026-12-02');
    expect(view(a)).toMatchObject({ owedC: 0, open: false });
    expect(tagLabel(view(a).tag, 'en', now())).toBe('Paid back');
    await refused(repay(a, 0.01, '2026-12-03'));

    const b = (await lend('B', 100, '2026-12-01')).id;
    for (let i = 0; i < 3; i++) await repay(b, 33.33, '2026-12-02');
    expect(view(b)).toMatchObject({ owedC: 1, open: true, paidPct: 99 });
    await refused(repay(b, 0.02, '2026-12-03'), 'overOwed');
    await repay(b, 0.01, '2026-12-03');
    expect(view(b).open).toBe(false);

    w = makeWorld();
    mockLedger = w.ledger;
    for (const x of [0.1, 0.2, 0.3]) await lend('X', x, '2026-12-01');
    expect(w.loans(now()).summary.owed).toBe(0.6);
  });

  it('scenario 55 — more than two decimals is refused, never rounded (DECISION 19)', async () => {
    expect(parseAmountCents('100.005')).toEqual({ error: 'amountTooManyDecimals' });
    await refused(lend('A', 100.005, '2026-12-01'), 'amountTooManyDecimals');
    const l = (await lend('A', 100, '2026-12-01')).id;
    await refused(repay(l, 50.005, '2026-12-02'), 'amountTooManyDecimals');
    expect(toCents(100.01)).toBe(10001);
  });

  it('scenario 56 — pending items never count toward loans while pending (linking confirms — DECISION 2026-12-08)', async () => {
    const l = (await lend('Omar', 3000, '2026-12-01')).id;
    const p = w.add('income', 1000, 'transfer_in', '2026-12-05', 'CIB', { status: 'pending' });
    expect(view(l).owedC).toBe(300000);
    // A pending row can't be put into a loan while it stays pending…
    const raw = await w.ledger.client.from('transactions').update({ loan_id: l, loan_role: 'repay' }).eq('id', p.id);
    expect(raw.error?.message).toContain('loan_pending');
    expect(view(l).owedC).toBe(300000);
    // …only by the write that confirms it.
    await repayFromPayment({ loanId: l, txn: p, today: now() });
    expect(view(l).owedC).toBe(200000);
    expect(w.rows().find((t) => t.id === p.id)?.status).toBe('confirmed');
    // A linked row can't be set back to pending.
    const lendRow = loanRows()[0];
    const { error } = await w.ledger.client.from('transactions').update({ status: 'pending' }).eq('id', lendRow.id);
    expect(error?.message).toContain('loan_pending');
  });

  it('scenario 57 — privacy between users', async () => {
    const aLoan = (await lend('Omar', 3000, '2026-12-01')).id;
    const aTxn = w.add('expense', 50, 'food', '2026-12-02');
    w.ledger.setUser('u2');
    expect(await listLoans()).toEqual([]);
    expect(w.loans(now()).summary.owed).toBe(0);
    await refused(recordRepayment({ loanId: aLoan, amount: 1, occurredAt: at('2026-12-03'), accountId: null, today: now() }));
    await refused(forgiveLoan({ loanId: aLoan, categorySlug: 'other_expense', today: now() }));
    await refused(updateLoan(aLoan, { name: 'Hacked', dueDate: null, note: null }));
    await deleteLoan(aLoan); // no-op for B
    await refused(lendFromPayment({ name: 'X', dueDate: null, note: null, txn: aTxn, today: now() }), 'linkNotAllowed');
    w.ledger.setUser('u1');
    expect(view(aLoan)).toMatchObject({ owedC: 300000 });
    expect(w.ledger.tables.loans.find((l) => l.id === aLoan)?.name).toBe('Omar');
    expect(w.rows().find((t) => t.id === aTxn.id)?.loan_id).toBeNull();
    // The database side: RLS on loans + a loan link that must match the row's owner.
    const sql = fs.readFileSync(path.resolve(__dirname, '../../../../supabase/migrations/0027_loans.sql'), 'utf8');
    expect(sql).toMatch(/alter table public\.loans enable row level security/);
    expect(sql).toMatch(/foreign key \(loan_id, user_id\)\s+references public\.loans \(id, user_id\)/);
    expect(sql).toMatch(/security invoker/);
  });

  it('scenario 58 — deleting the account a loan used (DECISION 20)', async () => {
    const l = (await lend('Omar', 3000, '2026-12-01', 'CIB')).id;
    // Account deletion (§8): its transactions are kept and become unassigned.
    w.ledger.tables.transactions.forEach((t) => {
      if (t.account_id === 'acc-cib') t.account_id = null;
    });
    w.ledger.tables.accounts = w.ledger.tables.accounts.filter((a) => a.id !== 'acc-cib');
    const v = view(l);
    expect(v.owedC).toBe(300000);
    const name = w.ledger.tables.accounts.find((a) => a.id === v.lend?.account_id)?.name ?? null;
    expect(metaLine(v.lentDay, name, 'en', now())).toBe('Lent 1 Dec · from a deleted account');
  });
});

// ===========================================================================
// J. The life of one loan over time
// ===========================================================================
describe('J. The life of one loan', () => {
  let id: string;
  async function created() {
    w.add('expense', 1000, 'food', '2026-12-02');
    setToday('2026-12-07');
    id = (await lend('Omar', 3000, '2026-12-07', 'Main', '2026-12-20')).id;
  }
  async function partlyRepaid() {
    await created();
    setToday('2026-12-15');
    await repay(id, 1000, '2026-12-15', 'CIB');
  }
  async function nextMonth() {
    await partlyRepaid();
    setToday('2027-01-03');
  }

  it('scenario 59 — created', async () => {
    await created();
    const v = view(id);
    expect(tagLabel(v.tag, 'en', now())).toBe('Due 20 Dec');
    expect(tagTone(v.tag)).toBe('neutral');
    expect([v.owedC, v.lentC, v.paidPct]).toEqual([300000, 300000, 0]);
    expect(metaLine(v.lentDay, 'Main', 'en', now())).toBe('Lent 7 Dec · from Main'); // DECISION 2
    expect(v.open).toBe(true); // Got money back + Forgive offered; Edit + Delete always
    expect(w.loans(now()).summary).toMatchObject({ owed: 3000, overdueCount: 0 });
    expect(bal().Main).toBe(6000);
    expect(w.home(DEC).expense).toBe(1000);
  });

  it('scenario 60 — partly repaid', async () => {
    await partlyRepaid();
    const v = view(id);
    expect(tagLabel(v.tag, 'en', now())).toBe('Due 20 Dec');
    expect(tagTone(v.tag)).toBe('warning');
    expect(v.owedC).toBe(200000);
    expect(v.paidPct).toBe(33);
    expect(w.loans(now()).summary).toMatchObject({ owed: 2000, paidBack: 1000 });
    expect(bal().CIB).toBe(6000);
    expect(w.home(DEC).income).toBe(0);
    const twice = await Promise.allSettled([repay(id, 2000, '2026-12-15'), repay(id, 2000, '2026-12-15')]);
    expect(twice.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  });

  it('scenario 61 — the due date passes', async () => {
    await partlyRepaid();
    await lend('Early', 10, '2026-12-01');
    setToday('2026-12-21');
    const v = view(id);
    expect(tagLabel(v.tag, 'en', now())).toBe('Overdue · 1 day');
    expect(w.loans(now()).open[0].loan.id).toBe(id);
    expect(w.loans(now()).summary.overdueCount).toBe(1);
    expect(w.home(DEC).expense).toBe(1000);
  });

  it('scenario 62 — the next month starts', async () => {
    await nextMonth();
    expect(tagLabel(view(id).tag, 'en', now())).toBe('Overdue · 14 days');
    expect(w.home(JAN).expense).toBe(0);
    expect(w.home(DEC).expense).toBe(1000);
    expect(w.loans(now()).summary).toMatchObject({ owed: 2000, overdueCount: 1 });
  });

  it('scenario 63a — … then paid in full ("Paid back" tile all-time — DECISION 17)', async () => {
    await nextMonth();
    setToday('2027-01-05');
    await repay(id, 2000, '2027-01-05', 'Main');
    const v = view(id);
    expect([v.open, tagLabel(v.tag, 'en', now()), v.paidPct]).toEqual([false, 'Paid back', 100]);
    expect(bal()).toMatchObject({ Main: 8000, CIB: 6000 });
    expect(w.ledger.netWorth()).toBe(14000);
    expect(w.loans(now()).summary).toMatchObject({ owed: 0, paidBack: 3000 });
    expect(w.home(JAN).income).toBe(0);
    await refused(repay(id, 2000, '2027-01-05'), 'closed');
    expect(bal()).toMatchObject({ Main: 8000, CIB: 6000 });
  });

  it('scenario 63b — … or forgiven', async () => {
    await nextMonth();
    setToday('2027-01-05');
    await forgive(id, '2027-01-05');
    expect(tagLabel(view(id).tag, 'en', now())).toBe('Forgiven');
    expect(w.home(JAN).expense).toBe(2000);
    expect(w.home(JAN).expenseByCategory[0]).toEqual({ slug: 'other_expense', total: 2000 });
    expect(w.home(DEC).expense).toBe(1000);
    expect(bal()).toMatchObject({ Main: 6000, CIB: 6000 });
    expect(w.ledger.netWorth()).toBe(12000);
    expect(w.loans(now()).summary.owed).toBe(0);
    await refused(forgive(id, '2027-01-05'), 'closed');
    expect(w.home(JAN).expense).toBe(2000);
  });

  it('scenario 63c — … or deleted', async () => {
    await nextMonth();
    setToday('2027-01-05');
    await deleteLoan(id);
    expect(bal()).toMatchObject({ Main: 9000, CIB: 5000 });
    expect(w.home(DEC).expense).toBe(1000);
    expect(w.home(JAN).expense).toBe(0);
    expect(loanRows()).toHaveLength(0);
    expect(w.loans(now()).summary.owed).toBe(0);
    await expect(deleteLoan(id)).resolves.toBeUndefined();
    expect(w.rows()).toHaveLength(1); // the Food & Drink spending is untouched
  });

  it('scenario 63d — … or forgiven then deleted', async () => {
    await nextMonth();
    setToday('2027-01-05');
    await forgive(id, '2027-01-05');
    await deleteLoan(id);
    expect(w.home(JAN).expense).toBe(0);
    expect(bal()).toMatchObject({ Main: 9000, CIB: 5000 });
  });

  it('scenario 64 — the same life with month start day 25', async () => {
    const life = async (forgiveDay: string, hh = 12, mm = 0) => {
      w = makeWorld({ startDay: 25 });
      mockLedger = w.ledger;
      setToday('2026-12-20');
      const l = (await lend('Omar', 3000, '2026-12-20')).id;
      setToday('2026-12-26');
      await repay(l, 1000, '2026-12-26');
      setToday(forgiveDay, hh, mm);
      await forgive(l, forgiveDay, 'other_expense', hh, mm);
      return w;
    };
    const NOV25 = { year: 2026, month: 10 }; // 25 Nov – 24 Dec
    const DEC25 = { year: 2026, month: 11 }; // 25 Dec – 24 Jan
    const JAN25 = { year: 2027, month: 0 };
    await life('2027-01-24');
    expect(w.home(DEC25).expense).toBe(2000);
    expect(w.home(NOV25).expense).toBe(0);
    expect(w.home(NOV25).income + w.home(DEC25).income).toBe(0);
    await life('2027-01-25');
    expect(w.home(JAN25).expense).toBe(2000);
    expect(w.home(DEC25).expense).toBe(0);
    // 23:59 local on 24 Jan: Home says December, and the server's UTC cycle agrees.
    await life('2027-01-24', 23, 59);
    expect(w.home(DEC25).expense).toBe(2000);
    expect(currentMonthKey(now(), 25)).toEqual(DEC25);
    expect(w.budget(now())).toBe(2000);
    // 01:00 local on 25 Jan (= 23:00 UTC on 24 Jan): Home says JANUARY, the UTC
    // budget cycle still says December. This is the adopt spec's open UTC
    // question, unchanged by this feature (reported as a spec gap).
    await life('2027-01-25', 1, 0);
    expect(w.home(JAN25).expense).toBe(2000);
    const cycle = monthlyCycle(now(), 25);
    expect(cycle.start.toISOString()).toBe('2026-12-25T00:00:00.000Z');
    expect(w.budget(now())).toBe(2000);
  });
});

// Sanity: the shared rule behaves as documented.
it('isLoanMoney: lend/repay/offset are loan money, forgiveness is spending', () => {
  const t = (loan_role: Transaction['loan_role']) => ({ loan_id: 'l', loan_role });
  expect([t('lend'), t('repay'), t('forgive_offset'), t('forgive')].map(isLoanMoney)).toEqual([true, true, true, false]);
  expect(isLoanMoney({ loan_id: null, loan_role: null })).toBe(false);
  expect(computeLoan).toBeDefined();
  expect(removeRepayment).toBeDefined();
  expect(LoanRuleError).toBeDefined();
});

// ===========================================================================
// K. Review fixes (cold review, 2026-12-08) — each proves a hole is closed.
// ===========================================================================
describe('K. Review fixes', () => {
  const tx = () => w.ledger.client.from('transactions');
  const accounts = () =>
    w.ledger.tables.accounts.filter((a) => a.user_id === 'u1').map((a) => ({ ...a, balance: a.opening_balance }));

  async function forgivenWithRepayment() {
    const l = await lend('Omar', 3000, '2026-12-01');
    await repay(l.id, 1000, '2026-12-03');
    await forgive(l.id, '2026-12-05');
    const rep = loanRows().find((t) => t.loan_role === 'repay')!;
    return { id: l.id, rep };
  }

  it('review 1 — a repayment of a forgiven loan cannot be removed (api, database, screen)', async () => {
    const { id, rep } = await forgivenWithRepayment();
    await refused(removeRepayment(rep), 'closed');
    // A raw delete that skips the app is refused by the delete guard.
    const del = await tx().delete().eq('id', rep.id);
    expect(del.error?.message).toContain('loan_forgiven');
    expect(view(id)).toMatchObject({ open: false, owedC: 0 });
    // The loan screen offers no remove (x) on a forgiven loan.
    mockParams = { id };
    const r = render(<LoanScreen />);
    await waitFor(() => expect(r.getByTestId('loan-action-delete')).toBeTruthy());
    expect(r.queryByTestId(`loan-remove-${rep.id}`)).toBeNull();
  });

  it('review 1 — a LINKED repayment of a forgiven loan cannot be unlinked by a raw update', async () => {
    const l = await lend('Omar', 3000, '2026-12-01');
    const income = w.add('income', 1000, 'transfer_in', '2026-12-04', 'CIB');
    await repayFromPayment({ loanId: l.id, txn: income, today: now() });
    await forgive(l.id, '2026-12-05');
    const linked = w.rows().find((t) => t.id === income.id)!;
    await refused(removeRepayment(linked), 'closed');
    const up = await tx().update({ loan_id: null, loan_role: null, loan_linked: false }).eq('id', income.id);
    expect(up.error?.message).toContain('loan_forgiven');
    expect(view(l.id).open).toBe(false);
  });

  it('review 1 — on an OPEN loan a single repayment can still be removed', async () => {
    const l = await lend('Omar', 3000, '2026-12-01');
    await repay(l.id, 1000, '2026-12-03');
    const rep = loanRows().find((t) => t.loan_role === 'repay')!;
    mockParams = { id: l.id };
    const r = render(<LoanScreen />);
    await waitFor(() => expect(r.getByTestId(`loan-remove-${rep.id}`)).toBeTruthy());
    await removeRepayment(rep);
    expect(view(l.id).owedC).toBe(300000);
  });

  it('review 2 — the money out, the forgiveness and its offset can only go with the whole loan', async () => {
    const { id } = await forgivenWithRepayment();
    for (const role of ['lend', 'forgive', 'forgive_offset'] as const) {
      const row = loanRows().find((t) => t.loan_role === role)!;
      const del = await tx().delete().eq('id', row.id);
      expect(del.error?.message).toContain('loan_row_locked');
    }
    const lendRow = loanRows().find((t) => t.loan_role === 'lend')!;
    const unlink = await tx().update({ loan_id: null, loan_role: null }).eq('id', lendRow.id);
    expect(unlink.error?.message).toContain('loan_row_locked');
    expect(loanRows()).toHaveLength(4);
    await deleteLoan(id); // delete_loan is allowed to remove all of it
    expect(loanRows()).toHaveLength(0);
    expect(w.ledger.tables.loans).toHaveLength(0);
  });

  it('review 3 — creating a loan is all-or-nothing', async () => {
    // The money-out insert fails → no loan is left behind.
    const bad = await w.ledger.client.rpc('create_loan', {
      p_name: 'Omar', p_due_date: null, p_note: null, p_amount: 0, p_occurred_at: at('2026-12-01'), p_account_id: ACC.Main,
    });
    expect(bad.error).toBeTruthy();
    expect(w.ledger.tables.loans).toHaveLength(0);
    // Linking a payment that another loan took in the meantime → no loan left.
    const pay = w.add('expense', 500, 'food', '2026-12-02');
    await lendFromPayment({ name: 'A', dueDate: null, note: null, txn: pay, today: now() });
    const stale = { ...pay }; // the sheet still holds the unlinked copy
    await refused(lendFromPayment({ name: 'B', dueDate: null, note: null, txn: stale, today: now() }));
    expect(w.ledger.tables.loans.map((l) => l.name)).toEqual(['A']);
  });

  it('review 3 — a loan with no money-out row is hidden, never "Paid back"', async () => {
    await lend('Real', 100, '2026-12-01');
    w.ledger.tables.loans.push({ id: 'ghost', user_id: 'u1', name: 'Ghost', due_date: null, note: null, created_at: at('2026-12-01') });
    const { open, closed, summary } = w.loans(now());
    expect([...open, ...closed].map((v) => v.loan.name)).toEqual(['Real']);
    expect(summary).toMatchObject({ openCount: 1, closedCount: 0, owed: 100 });
    expect(view('ghost').broken).toBe(true);
  });

  it('review 4 — two quick taps on Save lend once', async () => {
    const r = render(<LendSheet visible accounts={accounts()} locale="en" onClose={jest.fn()} onSaved={jest.fn()} />);
    fireEvent.changeText(r.getByTestId('lend-name'), 'Omar');
    fireEvent.changeText(r.getByTestId('lend-amount'), '500');
    await act(async () => {
      fireEvent.press(r.getByTestId('lend-save'));
      fireEvent.press(r.getByTestId('lend-save'));
    });
    expect(w.ledger.tables.loans).toHaveLength(1);
    expect(loanRows()).toHaveLength(1);
  });

  it('review 4 — two quick taps on Save repay once', async () => {
    const l = await lend('Omar', 3000, '2026-12-01');
    const r = render(<RepaySheet visible view={view(l.id)} accounts={accounts()} locale="en" onClose={jest.fn()} onSaved={jest.fn()} />);
    fireEvent.changeText(r.getByTestId('repay-amount'), '100');
    await act(async () => {
      fireEvent.press(r.getByTestId('repay-save'));
      fireEvent.press(r.getByTestId('repay-save'));
    });
    expect(loanRows().filter((t) => t.loan_role === 'repay')).toHaveLength(1);
  });

  it('review 4 — two quick taps on Forgive forgive once, with no error shown', async () => {
    const l = await lend('Omar', 3000, '2026-12-01');
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const r = render(<ForgiveSheet visible view={view(l.id)} locale="en" onClose={jest.fn()} onSaved={jest.fn()} />);
    fireEvent.press(r.getByTestId('forgive-save'));
    const confirm = alert.mock.calls[0][2]![1];
    await act(async () => {
      confirm.onPress?.();
      confirm.onPress?.();
    });
    expect(loanRows().filter((t) => t.loan_role === 'forgive')).toHaveLength(1);
    expect(r.queryByText(errorText('closed', 'en'))).toBeNull();
    alert.mockRestore();
  });

  it('review 6 — a forgive offset must mirror the single forgiveness, once', async () => {
    const l = await lend('Omar', 3000, '2026-12-01');
    const offset = (amount: number, account: string = ACC.Main) =>
      tx().insert({ type: 'income', amount, category_slug: 'loan_in', source: 'text', account_id: account, loan_id: l.id, loan_role: 'forgive_offset', occurred_at: at('2026-12-05') });
    expect((await offset(100)).error?.message).toContain('loan_bad_offset'); // no forgiveness yet
    await forgive(l.id, '2026-12-05');
    expect((await offset(3000)).error?.message).toContain('loan_bad_offset'); // a second offset
    expect(view(l.id).forgivenC).toBe(300000);
    expect(bal().Main).toBe(7000); // unchanged by the refused rows
  });

  it('review 6 — a mismatched offset in the forgive statement is refused (amount, account)', async () => {
    const l = await lend('Omar', 3000, '2026-12-01');
    const base = { source: 'text', occurred_at: at('2026-12-05'), loan_id: l.id };
    const pair = (offAmt: number, offAcc: string) =>
      tx().insert([
        { ...base, type: 'expense', amount: 3000, category_slug: 'other_expense', account_id: ACC.Main, loan_role: 'forgive' },
        { ...base, type: 'income', amount: offAmt, category_slug: 'loan_in', account_id: offAcc, loan_role: 'forgive_offset' },
      ]);
    expect((await pair(2999, ACC.Main)).error?.message).toContain('loan_bad_offset');
    expect((await pair(3000, ACC.CIB)).error?.message).toContain('loan_bad_offset');
    expect(loanRows()).toHaveLength(1); // all-or-nothing
  });

  it('review 6 — the database refuses future dates and a repayment before the lend date', async () => {
    const l = await lend('Omar', 3000, '2026-12-05');
    const raw = (day: string) =>
      tx().insert({ type: 'income', amount: 10, category_slug: 'loan_in', source: 'text', loan_id: l.id, loan_role: 'repay', occurred_at: at(day) });
    expect((await raw('2026-12-10')).error?.message).toContain('loan_future_date');
    expect((await raw('2026-12-02')).error?.message).toContain('loan_before_lend');
    expect((await raw('2026-12-05')).error).toBeNull(); // the lend day itself is fine
    const lendRaw = await w.ledger.client.rpc('create_loan', {
      p_name: 'Later', p_due_date: null, p_note: null, p_amount: 5, p_occurred_at: at('2026-12-12'), p_account_id: null,
    });
    expect(lendRaw.error?.message).toContain('loan_future_date');
  });
});
