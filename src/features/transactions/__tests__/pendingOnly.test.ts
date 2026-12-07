/**
 * Notification Reject / quick actions may run late (queued offline). They must
 * only ever touch a row that is STILL pending — never one the user already
 * confirmed, re-filed or linked to a loan in the app.
 */
import { createFakeLedger, type FakeLedger } from '../../loans/testing/fakeLedger';
import type { Transaction } from '../../../types';

let mockLedger: FakeLedger;
jest.mock('../../../lib/supabase', () => ({
  get supabase() {
    return mockLedger.client;
  },
}));

import { deletePendingTransaction, updatePendingTransaction } from '../api';

function row(id: string, status: 'pending' | 'confirmed'): Transaction {
  const at = new Date(2026, 11, 7, 12).toISOString();
  return {
    id, user_id: 'u1', type: 'expense', amount: 100, currency: 'EGP', category_slug: 'food', note: null,
    raw_text: null, source: 'sms', status, confidence: null, account_id: null, occurred_at: at, created_at: at,
    is_internal_transfer: false, loan_id: null, loan_role: null,
  };
}

beforeEach(() => {
  mockLedger = createFakeLedger();
  mockLedger.tables.transactions.push(row('p', 'pending'), row('c', 'confirmed'));
});

it('Reject deletes a pending row', async () => {
  expect(await deletePendingTransaction('p')).toBe(true);
  expect(mockLedger.tables.transactions.map((t) => t.id)).toEqual(['c']);
});

it('a late Reject never deletes a row that was confirmed meanwhile', async () => {
  expect(await deletePendingTransaction('c')).toBe(false);
  expect(mockLedger.tables.transactions.map((t) => t.id)).toEqual(['p', 'c']);
});

it('a late quick action never re-files a confirmed row', async () => {
  expect(await updatePendingTransaction('c', { category_slug: 'bills', status: 'confirmed' })).toBe(false);
  expect(mockLedger.tables.transactions.find((t) => t.id === 'c')!.category_slug).toBe('food');
  expect(await updatePendingTransaction('p', { category_slug: 'bills', status: 'confirmed' })).toBe(true);
  expect(mockLedger.tables.transactions.find((t) => t.id === 'p')).toMatchObject({ category_slug: 'bills', status: 'confirmed' });
});
