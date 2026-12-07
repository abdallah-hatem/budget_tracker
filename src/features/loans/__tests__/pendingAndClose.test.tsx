/**
 * Lent money, 2026-12-08 — "when I press already in the app it opens a sheet
 * that I can't close, also I would like the option to add a pending
 * transaction right to the loans".
 *
 * Scenario-style: the REAL Pending screen, PendingProvider, loans api and
 * sheets run against the in-memory ledger (RLS, the 0013 raw_text trigger, the
 * 0027 guard as redefined by 0028), and totals are read through the REAL
 * Home composition (testing/world.ts).
 */
import React, { useState } from 'react';
import { Dimensions, Modal, Text } from 'react-native';
import { act, fireEvent, render, waitFor, within } from '@testing-library/react-native';
import type { FakeLedger } from '../testing/fakeLedger';

let mockLedger: FakeLedger;
jest.mock('@/src/lib/supabase', () => ({
  get supabase() {
    return mockLedger.client;
  },
}));
jest.mock('expo-router', () => {
  const React = require('react');
  return {
    useRouter: () => ({ push: jest.fn(), back: jest.fn(), setParams: jest.fn() }),
    router: { push: jest.fn() },
    useLocalSearchParams: () => ({}),
    useFocusEffect: (cb: () => void) => React.useEffect(cb, [cb]),
  };
});
jest.mock('@/src/features/auth/SessionProvider', () => ({
  useSession: () => ({ profile: { locale: 'en' } }),
}));
jest.mock('../../auth/SessionProvider', () => ({
  useSession: () => ({ profile: { locale: 'en' } }),
}));

import PendingScreen from '../../../../app/(tabs)/pending';
import { PendingProvider, usePendingContext } from '../../transactions/PendingProvider';
import { DataSyncProvider } from '../../sync/dataSync';
import { EditLoanSheet, ForgiveSheet, LendSheet, PICK_PAGE, RepaySheet, SHEET_TOP_GAP } from '../LoanSheets';
import { lendMoney, repayFromPayment } from '../api';
import { makeWorld, at, dayDate, DEC, type World } from '../testing/world';
import { clearLoanNames } from '../loanNames';
import type { Transaction } from '../../../types';

let w: World;
const now = () => new Date();

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask', 'setTimeout', 'setInterval'] });
  jest.setSystemTime(dayDate('2026-12-07'));
  w = makeWorld();
  mockLedger = w.ledger;
  clearLoanNames();
});
afterEach(() => jest.useRealTimers());

const accounts = () =>
  w.ledger.tables.accounts.filter((a) => a.user_id === 'u1').map((a) => ({ ...a, balance: a.opening_balance }));
const row = (id: string) => w.rows().find((t) => t.id === id)!;
const pendingCount = () => w.rows().filter((t) => t.status === 'pending').length;

function CountProbe() {
  const { count } = usePendingContext();
  return <Text testID="pending-count">{String(count)}</Text>;
}

function renderPending() {
  return render(
    <DataSyncProvider>
      <PendingProvider>
        <CountProbe />
        <PendingScreen />
      </PendingProvider>
    </DataSyncProvider>,
  );
}

async function lend(name: string, amount: number, day: string) {
  return lendMoney({ name, dueDate: null, note: null, amount, occurredAt: at(day), accountId: 'acc-main', today: now() });
}

// ===========================================================================
// Pending → loans
// ===========================================================================
describe('Pending → "Add to loans"', () => {
  it('a pending expense becomes a new loan: confirmed, text cleared, Pending count drops, Home totals unchanged', async () => {
    w.add('expense', 250, 'food', '2026-12-03'); // ordinary confirmed spending
    const other = w.add('expense', 90, 'transport', '2026-12-06', 'Main', { status: 'pending', raw_text: 'CIB: EGP 90 Uber' });
    const p = w.add('expense', 700, 'other_expense', '2026-12-05', 'CIB', {
      status: 'pending',
      raw_text: 'CIB: EGP 700 InstaPay to OMAR',
    });
    const homeBefore = w.home(DEC);
    const balBefore = w.ledger.balances();

    const r = renderPending();
    await waitFor(() => expect(r.getByTestId('pending-count')).toHaveTextContent('2'));
    fireEvent.press(await r.findByTestId(`pending-loan-${p.id}`));

    // The Lend sheet opens with that item already picked (locked), tagged Pending,
    // and says saving confirms it. No manual amount / pick list.
    const sheet = await r.findByTestId('lend-sheet');
    expect(within(sheet).getByTestId(`loan-pick-${p.id}`)).toBeTruthy();
    expect(within(sheet).getByTestId(`loan-pick-pending-${p.id}`)).toHaveTextContent('Pending');
    expect(within(sheet).getByTestId('loan-pick-confirms')).toBeTruthy();
    expect(r.queryByTestId('lend-amount')).toBeNull();
    expect(r.queryByTestId('lend-pick')).toBeNull();

    fireEvent.changeText(r.getByTestId('lend-name'), 'Omar');
    await act(async () => {
      fireEvent.press(r.getByTestId('lend-save'));
    });

    await waitFor(() => expect(r.queryByTestId(`pending-loan-${p.id}`)).toBeNull());
    await waitFor(() => expect(r.getByTestId('pending-count')).toHaveTextContent('1'));
    expect(r.queryByTestId('lend-sheet')).toBeNull();
    expect(r.getByTestId(`pending-loan-${other.id}`)).toBeTruthy();

    // Confirmed exactly like Confirm (§6, §12 rule 13), and now the loan's money out.
    expect(row(p.id)).toMatchObject({
      status: 'confirmed',
      raw_text: null,
      loan_role: 'lend',
      loan_linked: true,
      category_slug: 'loan_out',
      loan_original_category: 'other_expense',
    });
    expect(pendingCount()).toBe(1);
    const { open, summary } = w.loans(now());
    expect(open.map((v) => v.loan.name)).toEqual(['Omar']);
    expect(summary.owed).toBe(700);

    // Loan money never counts: Home is exactly as before (the pending item
    // didn't count either). The account moves, as the money really left.
    const homeAfter = w.home(DEC);
    expect(homeAfter.expense).toBe(homeBefore.expense);
    expect(homeAfter.income).toBe(homeBefore.income);
    expect(homeAfter.expense).toBe(250);
    expect(w.ledger.balances()).toEqual({ ...balBefore, CIB: balBefore.CIB - 700 });
  });

  it('a pending income becomes money back on an open loan (chooser → Got money back)', async () => {
    const loan = await lend('Omar', 3000, '2026-12-01');
    await lend('Sara', 500, '2026-12-02');
    const p = w.add('income', 1000, 'transfer_in', '2026-12-05', 'CIB', {
      status: 'pending',
      raw_text: 'CIB: EGP 1000 received from OMAR',
    });
    const homeBefore = w.home(DEC);

    const r = renderPending();
    fireEvent.press(await r.findByTestId(`pending-loan-${p.id}`));

    // The chooser lists open loans: friend + what's left.
    const choose = await r.findByTestId(`pending-loan-choose-${loan.id}`);
    expect(within(choose).getByText('Omar')).toBeTruthy();
    expect(within(choose).getByText(/3,000.*left/)).toBeTruthy();
    fireEvent.press(choose);

    const sheet = await r.findByTestId('repay-sheet');
    expect(within(sheet).getByTestId(`loan-pick-${p.id}`)).toBeTruthy();
    expect(r.queryByTestId('repay-amount')).toBeNull();
    await act(async () => {
      fireEvent.press(r.getByTestId('repay-save'));
    });

    await waitFor(() => expect(r.queryByTestId(`pending-loan-${p.id}`)).toBeNull());
    await waitFor(() => expect(r.getByTestId('pending-count')).toHaveTextContent('0'));
    expect(row(p.id)).toMatchObject({ status: 'confirmed', raw_text: null, loan_role: 'repay', loan_id: loan.id });
    const v = w.loans(now()).views.find((x) => x.loan.id === loan.id)!;
    expect(v.owedC).toBe(200000);
    expect(w.home(DEC).income).toBe(homeBefore.income); // money back is never income
  });

  it('no open loans: the chooser says so and offers nothing else; closing leaves the item pending', async () => {
    const closed = await lend('Paid', 100, '2026-12-01');
    w.add('income', 100, 'transfer_in', '2026-12-02', 'Main', { loan_id: closed.id, loan_role: 'repay' });
    const p = w.add('income', 400, 'transfer_in', '2026-12-05', 'CIB', { status: 'pending', raw_text: 'CIB: EGP 400' });
    const before = { ...row(p.id) };

    const r = renderPending();
    fireEvent.press(await r.findByTestId(`pending-loan-${p.id}`));
    expect(await r.findByTestId('pending-loan-none')).toHaveTextContent(/no open loans/);
    expect(r.queryAllByTestId(/^pending-loan-choose-/)).toHaveLength(0);
    expect(r.queryByTestId('repay-sheet')).toBeNull();

    fireEvent.press(r.getByTestId('pending-loan-chooser-close'));
    await waitFor(() => expect(r.queryByTestId('pending-loan-chooser')).toBeNull());
    expect(row(p.id)).toEqual(before);
  });

  it('cancelling at any step leaves the item pending and untouched', async () => {
    const loan = await lend('Omar', 3000, '2026-12-01');
    const e = w.add('expense', 700, 'food', '2026-12-05', 'CIB', { status: 'pending', raw_text: 'CIB: EGP 700' });
    const i = w.add('income', 300, 'transfer_in', '2026-12-05', 'CIB', { status: 'pending', raw_text: 'CIB: EGP 300' });
    const snap = () => [row(e.id), row(i.id)].map((t) => ({ ...t }));
    const before = snap();
    const loansBefore = w.ledger.tables.loans.length;

    const r = renderPending();
    // Expense: Lend sheet, typed a name, then ×.
    fireEvent.press(await r.findByTestId(`pending-loan-${e.id}`));
    await r.findByTestId('lend-sheet');
    fireEvent.changeText(r.getByTestId('lend-name'), 'Omar');
    fireEvent.press(r.getByTestId('lend-sheet-close'));
    await waitFor(() => expect(r.queryByTestId('lend-sheet')).toBeNull());

    // Income: chooser → Got money back, then the backdrop.
    fireEvent.press(r.getByTestId(`pending-loan-${i.id}`));
    fireEvent.press(await r.findByTestId(`pending-loan-choose-${loan.id}`));
    await r.findByTestId('repay-sheet');
    fireEvent.press(r.getByTestId('repay-sheet-backdrop'));
    await waitFor(() => expect(r.queryByTestId('repay-sheet')).toBeNull());

    // Income: chooser, then ×.
    fireEvent.press(r.getByTestId(`pending-loan-${i.id}`));
    await r.findByTestId('pending-loan-chooser');
    fireEvent.press(r.getByTestId('pending-loan-chooser-close'));
    await waitFor(() => expect(r.queryByTestId('pending-loan-chooser')).toBeNull());

    expect(snap()).toEqual(before);
    expect(w.ledger.tables.loans).toHaveLength(loansBefore);
    expect(r.getByTestId('pending-count')).toHaveTextContent('2');
    expect(r.getByTestId(`pending-loan-${e.id}`)).toBeTruthy();
    expect(r.getByTestId(`pending-loan-${i.id}`)).toBeTruthy();
  });

  it('the income flow keeps ONE Modal mounted from chooser to Got money back to saved', async () => {
    const loan = await lend('Omar', 3000, '2026-12-01');
    const p = w.add('income', 1000, 'transfer_in', '2026-12-05', 'CIB', { status: 'pending', raw_text: 'x' });
    const r = renderPending();
    // Presented modals (the screen's own edit Modal sits mounted with visible=false).
    const modals = () => r.UNSAFE_queryAllByType(Modal).filter((n) => n.type === Modal && n.props.visible !== false);
    fireEvent.press(await r.findByTestId(`pending-loan-${p.id}`));
    await r.findByTestId(`pending-loan-choose-${loan.id}`);
    expect(modals()).toHaveLength(1);
    const first = modals()[0];
    fireEvent.press(r.getByTestId(`pending-loan-choose-${loan.id}`));
    await r.findByTestId('repay-sheet');
    // Same Modal, never closed and reopened: only its content switched.
    expect(modals()).toHaveLength(1);
    expect(modals()[0]).toBe(first);
    expect(first.props.visible).toBe(true);
    await act(async () => {
      fireEvent.press(r.getByTestId('repay-save'));
    });
    await waitFor(() => expect(modals()).toHaveLength(0));
    expect(row(p.id)).toMatchObject({ status: 'confirmed', loan_id: loan.id });
  });

  it('the chooser disables loans the item can\'t fit, with the reason; none fit → it says so', async () => {
    const omar = await lend('Omar', 3000, '2026-12-01');
    const sara = await lend('Sara', 500, '2026-12-02');
    const late = await lend('Late', 5000, '2026-12-06');
    const p = w.add('income', 1000, 'transfer_in', '2026-12-05', 'CIB', { status: 'pending' });
    const r = renderPending();
    fireEvent.press(await r.findByTestId(`pending-loan-${p.id}`));
    await r.findByTestId(`pending-loan-choose-${omar.id}`);
    expect(r.queryByTestId(`pending-loan-misfit-${omar.id}`)).toBeNull();
    expect(r.getByTestId(`pending-loan-misfit-${sara.id}`)).toHaveTextContent('More than owed');
    expect(r.getByTestId(`pending-loan-misfit-${late.id}`)).toHaveTextContent('Dated before the loan');
    expect(r.getByTestId(`pending-loan-choose-${sara.id}`)).toBeDisabled();
    expect(r.queryByTestId('pending-loan-nofit')).toBeNull();
    fireEvent.press(r.getByTestId(`pending-loan-choose-${sara.id}`));
    expect(r.queryByTestId('repay-sheet')).toBeNull();
    expect(r.getByTestId('pending-loan-chooser')).toBeTruthy();

    // Pay Omar off elsewhere → no loan fits; the chooser says so.
    await w.ledger.client.rpc('delete_loan', { p_loan_id: omar.id });
    fireEvent.press(r.getByTestId('pending-loan-chooser-close'));
    await waitFor(() => expect(r.queryByTestId('pending-loan-chooser')).toBeNull());
    fireEvent.press(r.getByTestId(`pending-loan-${p.id}`));
    expect(await r.findByTestId('pending-loan-nofit')).toHaveTextContent(/doesn't fit any open loan/);
    expect(r.getByTestId(`pending-loan-choose-${late.id}`)).toBeDisabled();
    expect(row(p.id).status).toBe('pending');
  });

  it('a stale copy of the item (edited or confirmed since it was picked) is not linked', async () => {
    const l = await lend('Omar', 3000, '2026-12-01');
    const p = w.add('income', 1000, 'transfer_in', '2026-12-05', 'CIB', { status: 'pending', raw_text: 'x' });
    const stale = { ...p };
    // Re-categorised elsewhere after the sheet loaded it:
    await w.ledger.client.from('transactions').update({ category_slug: 'salary' }).eq('id', p.id);
    let err: unknown = null;
    await repayFromPayment({ loanId: l.id, txn: stale, today: now() }).catch((e) => (err = e));
    expect(err).toEqual(expect.objectContaining({ code: 'linkNotAllowed' }));
    expect(row(p.id)).toMatchObject({ loan_id: null, category_slug: 'salary', status: 'pending', loan_original_category: null });
    // Confirmed elsewhere after it was picked (the copy still says pending):
    const stale2 = { ...row(p.id) };
    await w.ledger.client.from('transactions').update({ status: 'confirmed' }).eq('id', p.id);
    err = null;
    await repayFromPayment({ loanId: l.id, txn: stale2, today: now() }).catch((e) => (err = e));
    expect(err).toEqual(expect.objectContaining({ code: 'linkNotAllowed' }));
    expect(row(p.id).loan_id).toBeNull();
    // A fresh copy links fine.
    await repayFromPayment({ loanId: l.id, txn: { ...row(p.id) }, today: now() });
    expect(row(p.id)).toMatchObject({ loan_id: l.id, loan_original_category: 'salary' });
  });

  it('items the pick list would refuse (older than 60 days) get no "Add to loans"', async () => {
    const old = w.add('expense', 50, 'food', '2026-09-01', 'Main', { status: 'pending' });
    const ok = w.add('expense', 50, 'food', '2026-12-01', 'Main', { status: 'pending' });
    const r = renderPending();
    await r.findByTestId(`pending-loan-${ok.id}`);
    expect(r.queryByTestId(`pending-loan-${old.id}`)).toBeNull();
  });
});

// ===========================================================================
// The database rules (fake mirrors 0028)
// ===========================================================================
describe('0028 rules (mirrored in fakeLedger)', () => {
  const tx = () => w.ledger.client.from('transactions');

  it('create_loan links a pending expense only by confirming it, and clears its text', async () => {
    const p = w.add('expense', 700, 'food', '2026-12-05', 'Main', { status: 'pending', raw_text: 'CIB: EGP 700' });
    const res = await w.ledger.client.rpc('create_loan', { p_name: 'Ali', p_due_date: null, p_note: null, p_txn_id: p.id });
    expect(res.error).toBeNull();
    expect(row(p.id)).toMatchObject({ status: 'confirmed', raw_text: null, loan_role: 'lend' });
  });

  it('create_loan still refuses a paired internal transfer, pending or not', async () => {
    const p = w.add('expense', 700, 'food', '2026-12-05', 'Main', { status: 'pending', is_internal_transfer: true });
    const res = await w.ledger.client.rpc('create_loan', { p_name: 'Ali', p_due_date: null, p_note: null, p_txn_id: p.id });
    expect(res.error?.message).toContain('loan_link_not_allowed');
    expect(w.ledger.tables.loans).toHaveLength(0);
    expect(row(p.id).status).toBe('pending');
  });

  it('the guard refuses a pending row that stays pending while getting a loan_id', async () => {
    const l = await lend('Omar', 3000, '2026-12-01');
    const p = w.add('income', 100, 'transfer_in', '2026-12-05', 'Main', { status: 'pending', raw_text: 'x' });
    const stay = await tx().update({ loan_id: l.id, loan_role: 'repay' }).eq('id', p.id);
    expect(stay.error?.message).toContain('loan_pending');
    expect(row(p.id)).toMatchObject({ status: 'pending', loan_id: null, raw_text: 'x' });
    const both = await tx().update({ loan_id: l.id, loan_role: 'repay', status: 'confirmed' }).eq('id', p.id);
    expect(both.error).toBeNull();
    // The guard clears the text even when the write didn't ask to.
    expect(row(p.id)).toMatchObject({ status: 'confirmed', raw_text: null, loan_id: l.id });
  });
});

// ===========================================================================
// Sheets can always be closed
// ===========================================================================
describe('loan sheets close', () => {
  type Which = 'lend' | 'repay' | 'edit-loan' | 'forgive';

  function Harness({ which, view }: { which: Which; view: ReturnType<World['loans']>['views'][number] | null }) {
    const [open, setOpen] = useState(true);
    const common = { visible: open, locale: 'en' as const, onClose: () => setOpen(false), onSaved: jest.fn() };
    if (which === 'lend') return <LendSheet {...common} accounts={accounts()} />;
    if (which === 'repay') return <RepaySheet {...common} view={view} accounts={accounts()} />;
    if (which === 'edit-loan') return <EditLoanSheet {...common} view={view} />;
    return <ForgiveSheet {...common} view={view} />;
  }

  it.each<Which>(['lend', 'repay', 'edit-loan', 'forgive'])('the × closes the %s sheet', async (which) => {
    const l = await lend('Omar', 3000, '2026-12-01');
    const v = w.loans(now()).views.find((x) => x.loan.id === l.id)!;
    const r = render(<Harness which={which} view={v} />);
    const id = `${which}-sheet`;
    expect(r.getByTestId(id)).toBeTruthy();
    const close = r.getByTestId(`${id}-close`);
    expect(close.props.accessibilityLabel).toBe('Close');
    expect(close).toHaveStyle({ width: 44, height: 44 });
    fireEvent.press(close);
    await waitFor(() => expect(r.queryByTestId(id)).toBeNull());
  });

  it('the sheet top stays at least insets.top + 48 below the screen top (backdrop always tappable)', () => {
    const r = render(<LendSheet visible accounts={accounts()} locale="en" onClose={jest.fn()} onSaved={jest.fn()} />);
    const { height } = Dimensions.get('window');
    // Test insets are 0 (jest-setup).
    expect(r.getByTestId('lend-sheet')).toHaveStyle({ maxHeight: height - 0 - SHEET_TOP_GAP });
    expect(r.getByTestId('lend-sheet-backdrop')).toBeTruthy();
  });
});

// ===========================================================================
// The pick list
// ===========================================================================
describe('pick list', () => {
  function seed(n: number): Transaction[] {
    const out: Transaction[] = [];
    for (let k = 0; k < n; k++) {
      const day = new Date(2026, 11, 7 - k); // 7 Dec back, one a day
      const key = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
      out.push(w.add('expense', 10 + k, 'food', key, 'Main', k === 3 ? { status: 'pending' } : {}));
    }
    return out;
  }

  it(`shows the ${PICK_PAGE} most recent, "Show more" reveals the rest; pending ones are tagged`, async () => {
    const rows = seed(25);
    const r = render(<LendSheet visible accounts={accounts()} locale="en" onClose={jest.fn()} onSaved={jest.fn()} />);
    fireEvent.press(r.getByTestId('lend-pick'));
    await waitFor(() => expect(r.queryAllByTestId(/^loan-pick-seed-/)).toHaveLength(20));
    // The 20 newest, newest first.
    expect(r.queryAllByTestId(/^loan-pick-seed-/).map((n) => n.props.testID)).toEqual(
      rows.slice(0, 20).map((t) => `loan-pick-${t.id}`),
    );
    expect(r.getByTestId(`loan-pick-pending-${rows[3].id}`)).toHaveTextContent('Pending');
    const more = r.getByTestId('lend-show-more');
    expect(more).toHaveTextContent('Show 5 more');
    fireEvent.press(more);
    expect(r.queryAllByTestId(/^loan-pick-seed-/)).toHaveLength(25);
    expect(r.queryByTestId('lend-show-more')).toBeNull();
  });

  it('"Enter it manually" sits at the top of the list and goes back to manual entry', async () => {
    seed(3);
    const r = render(<LendSheet visible accounts={accounts()} locale="en" onClose={jest.fn()} onSaved={jest.fn()} />);
    fireEvent.press(r.getByTestId('lend-pick'));
    await waitFor(() => expect(r.queryAllByTestId(/^loan-pick-seed-/)).toHaveLength(3));
    const manual = r.getByTestId('lend-enter-new');
    expect(manual).toHaveTextContent('Enter it manually instead');
    // Above the first payment in render order.
    const ids = JSON.stringify(r.toJSON());
    expect(ids.indexOf('"lend-enter-new"')).toBeLessThan(ids.indexOf('"loan-pick-seed-'));
    fireEvent.press(manual);
    expect(r.getByTestId('lend-amount')).toBeTruthy();
    expect(r.queryAllByTestId(/^loan-pick-seed-/)).toHaveLength(0);
  });

  it('the repay pick list offers pending income too, and caps the same way', async () => {
    const l = await lend('Omar', 30000, '2026-11-01');
    for (let k = 0; k < 22; k++) {
      w.add('income', 5, 'transfer_in', `2026-12-0${1 + (k % 7)}`, 'Main', k === 0 ? { status: 'pending' } : {});
    }
    const v = w.loans(now()).views.find((x) => x.loan.id === l.id)!;
    const r = render(<RepaySheet visible view={v} accounts={accounts()} locale="en" onClose={jest.fn()} onSaved={jest.fn()} />);
    fireEvent.press(r.getByTestId('repay-pick'));
    await waitFor(() => expect(r.queryAllByTestId(/^loan-pick-seed-/)).toHaveLength(20));
    fireEvent.press(r.getByTestId('repay-show-more'));
    expect(r.queryAllByTestId(/^loan-pick-seed-/)).toHaveLength(22);
    expect(r.queryAllByTestId(/^loan-pick-pending-/)).toHaveLength(1);
  });
});
