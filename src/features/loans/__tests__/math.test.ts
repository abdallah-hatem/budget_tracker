/** Unit rules for loans/math.ts: still owed, tags, ordering, validation, link candidates, revert. */
import {
  computeLoan,
  groupLoans,
  summarizeLoans,
  loanTag,
  parseAmountCents,
  validateName,
  validateLendDates,
  validateDueDate,
  validateRepayment,
  forgiveAmountCents,
  linkCandidates,
  revertCategory,
  daysBetween,
} from '../math';
import type { Loan, LoanRole, Transaction } from '../../../types';

const d = (day: string, hh = 12) => {
  const [y, m, dd] = day.split('-').map(Number);
  return new Date(y, m - 1, dd, hh);
};
const loan = (id: string, due: string | null = null, created = '2026-12-01'): Loan => ({
  id, user_id: 'u1', name: id, due_date: due, note: null, created_at: d(created).toISOString(),
});
let n = 0;
function row(loanId: string | null, role: LoanRole | null, amount: number, day: string, extra: Partial<Transaction> = {}): Transaction {
  n += 1;
  return {
    id: `t${n}`, user_id: 'u1', type: role === 'lend' || role === 'forgive' ? 'expense' : 'income', amount,
    currency: 'EGP', category_slug: role === 'lend' ? 'loan_out' : 'loan_in', note: null, raw_text: null,
    source: 'text', status: 'confirmed', confidence: null, account_id: 'a', is_internal_transfer: false,
    loan_id: loanId, loan_role: role, occurred_at: d(day).toISOString(), created_at: d(day).toISOString(), ...extra,
  };
}
const TODAY = d('2026-12-07');

describe('still owed', () => {
  it('is lent − paid back − forgiven, in whole piastres', () => {
    const txns = [row('A', 'lend', 1000.1, '2026-12-01'), row('A', 'repay', 0.1, '2026-12-02'), row('A', 'repay', 0.2, '2026-12-03')];
    const v = computeLoan(loan('A'), txns, TODAY);
    expect(v.owedC).toBe(99980); // float 1000.1-0.1-0.2 would drift
    expect(v.open).toBe(true);
  });
  it('closes at exactly 0, and 1 piastre owed stays open at 99%', () => {
    const one = computeLoan(loan('A'), [row('A', 'lend', 100, '2026-12-01'), row('A', 'repay', 99.99, '2026-12-02')], TODAY);
    expect(one.owedC).toBe(1);
    expect(one.open).toBe(true);
    expect(one.paidPct).toBe(99);
    const done = computeLoan(loan('A'), [row('A', 'lend', 100, '2026-12-01'), row('A', 'repay', 100, '2026-12-05')], TODAY);
    expect(done.open).toBe(false);
    expect(done.paidPct).toBe(100);
    expect(done.closedDay).toBe('2026-12-05');
    expect(done.tag).toEqual({ kind: 'paid' });
  });
  it('forgiven closes on the forgiveness day; pending rows are ignored', () => {
    const v = computeLoan(
      loan('A'),
      [row('A', 'lend', 500, '2026-12-01'), row('A', 'repay', 100, '2026-12-02', { status: 'pending' }), row('A', 'forgive', 500, '2026-12-06')],
      TODAY,
    );
    expect(v.backC).toBe(0);
    expect(v.closedDay).toBe('2026-12-06');
    expect(v.tag).toEqual({ kind: 'forgiven' });
  });
});

describe('tags (decision 14) as today moves', () => {
  const tag = (today: string, due: string | null = '2026-12-20') => loanTag({ open: true, forgivenC: 0, dueDate: due }, d(today));
  it('no due date', () => expect(tag('2026-12-07', null)).toEqual({ kind: 'noDue' }));
  it('far → not soon; day 8 not soon; day 7 soon', () => {
    expect(tag('2026-12-01')).toEqual({ kind: 'due', date: '2026-12-20', soon: false });
    expect(tag('2026-12-12')).toEqual({ kind: 'due', date: '2026-12-20', soon: false });
    expect(tag('2026-12-13')).toEqual({ kind: 'due', date: '2026-12-20', soon: true });
  });
  it('the due day itself is "today", the day after is overdue 1 day', () => {
    expect(tag('2026-12-20')).toEqual({ kind: 'dueToday' });
    expect(tag('2026-12-21')).toEqual({ kind: 'overdue', days: 1 });
    expect(tag('2027-01-03')).toEqual({ kind: 'overdue', days: 14 });
  });
  it('late in the evening still counts the local day', () => {
    expect(loanTag({ open: true, forgivenC: 0, dueDate: '2026-12-20' }, new Date(2026, 11, 20, 23, 59))).toEqual({ kind: 'dueToday' });
  });
  it('daysBetween is DST-safe', () => expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2));
});

describe('ordering and summary', () => {
  it('open: by due date, no-due last; closed: newest close first; Paid back is all-time', () => {
    const txns = [
      row('late', 'lend', 100, '2026-12-01'),
      row('soon', 'lend', 200, '2026-12-01'),
      row('none', 'lend', 300, '2026-12-01'),
      row('c1', 'lend', 50, '2026-11-01'), row('c1', 'repay', 50, '2026-11-10'),
      row('c2', 'lend', 70, '2026-11-01'), row('c2', 'repay', 70, '2026-11-20'),
    ];
    const views = [loan('none'), loan('late', '2026-12-30'), loan('soon', '2026-12-09'), loan('c1'), loan('c2')].map((l) =>
      computeLoan(l, txns, TODAY),
    );
    const g = groupLoans(views);
    expect(g.open.map((v) => v.loan.id)).toEqual(['soon', 'late', 'none']);
    expect(g.closed.map((v) => v.loan.id)).toEqual(['c2', 'c1']);
    const s = summarizeLoans(views);
    expect(s.owed).toBe(600);
    expect(s.paidBack).toBe(120);
  });
});

describe('validation', () => {
  it('names: trimmed, 1–40', () => {
    expect(validateName('  Omar ')).toEqual({ name: 'Omar' });
    expect(validateName('   ')).toEqual({ error: 'nameRequired' });
    expect(validateName('x'.repeat(41))).toEqual({ error: 'nameTooLong' });
    expect(validateName('x'.repeat(40))).toEqual({ name: 'x'.repeat(40) });
  });
  it('amounts: > 0, ≤ 2 decimals refused not rounded, commas ok', () => {
    expect(parseAmountCents('1,500.25')).toEqual({ cents: 150025 });
    expect(parseAmountCents('10.005')).toEqual({ error: 'amountTooManyDecimals' });
    expect(parseAmountCents('0')).toEqual({ error: 'amountNotPositive' });
    expect(parseAmountCents('-5')).toEqual({ error: 'amountNotPositive' });
    expect(parseAmountCents('abc')).toEqual({ error: 'amountInvalid' });
    expect(parseAmountCents('')).toEqual({ error: 'amountInvalid' });
  });
  it('lend dates: not future, due not before lend day (same day ok)', () => {
    expect(validateLendDates(d('2026-12-08'), null, TODAY)).toBe('futureDate');
    expect(validateLendDates(d('2026-12-05'), '2026-12-04', TODAY)).toBe('dueBeforeLend');
    expect(validateLendDates(d('2026-12-05'), '2026-12-05', TODAY)).toBeNull();
    expect(validateDueDate('2026-11-30', '2026-12-01')).toBe('dueBeforeLend');
    expect(validateDueDate(null, '2026-12-01')).toBeNull();
  });
  it('repayment: ≤ owed, open, not before lend, not future', () => {
    const v = { owedC: 1000, open: true, lentDay: '2026-12-03' };
    expect(validateRepayment(v, 1000, TODAY, TODAY)).toBeNull();
    expect(validateRepayment(v, 1001, TODAY, TODAY)).toBe('overOwed');
    expect(validateRepayment(v, 0, TODAY, TODAY)).toBe('amountNotPositive');
    expect(validateRepayment(v, 10, d('2026-12-02'), TODAY)).toBe('beforeLend');
    expect(validateRepayment(v, 10, d('2026-12-08'), TODAY)).toBe('futureDate');
    expect(validateRepayment({ ...v, open: false, owedC: 0 }, 10, TODAY, TODAY)).toBe('closed');
  });
  it('forgive: exactly what is owed, only while open', () => {
    expect(forgiveAmountCents({ owedC: 250, open: true })).toBe(250);
    expect(forgiveAmountCents({ owedC: 0, open: false })).toBeNull();
  });
});

describe('link candidates (decision 6, widened to pending 2026-12-08)', () => {
  const NC = new Set(['c_inv']);
  const SYS = new Set(['loan_out', 'loan_in']);
  const ex = (day: string, extra: Partial<Transaction> = {}) =>
    row(null, null, 100, day, { type: 'expense', category_slug: 'food', ...extra });
  it('60 days back, confirmed or pending, not transfer, not linked, not flagged/system; newest first', () => {
    const ok1 = ex('2026-10-08'); // exactly 60 days back
    const ok2 = ex('2026-12-07');
    // 2026-12-08: pending items are offered too (linking confirms them).
    const okPending = ex('2026-12-01', { status: 'pending' });
    const all = [
      ok1,
      ok2,
      okPending,
      ex('2026-10-07'), // 61 days
      ex('2026-12-08'), // future
      ex('2026-10-07', { status: 'pending' }), // pending, but 61 days
      ex('2026-12-01', { status: 'pending', is_internal_transfer: true }),
      ex('2026-12-01', { status: 'pending', category_slug: 'c_inv' }),
      ex('2026-12-01', { is_internal_transfer: true }),
      ex('2026-12-01', { loan_id: 'X', loan_role: 'lend' }),
      ex('2026-12-01', { category_slug: 'c_inv' }),
      ex('2026-12-01', { category_slug: 'loan_out' }),
      ex('2026-12-01', { type: 'income', category_slug: 'salary' }),
    ];
    expect(linkCandidates(all, 'expense', TODAY, NC, SYS).map((t) => t.id)).toEqual([ok2.id, okPending.id, ok1.id]);
  });
});

describe('revertCategory', () => {
  it('goes back to the original, or Other when it is gone', () => {
    expect(revertCategory({ type: 'expense', loan_original_category: 'food' }, () => true)).toBe('food');
    expect(revertCategory({ type: 'expense', loan_original_category: 'c_gone' }, () => false)).toBe('other_expense');
    expect(revertCategory({ type: 'income', loan_original_category: null }, () => true)).toBe('other_income');
  });
});
