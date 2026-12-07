import { insertTransaction, updateTransaction, deleteTransaction, listTransactions, firstTransactionAt } from '../api';
import { supabase } from '../../../lib/supabase';
import type { NewTransaction, Transaction } from '../../../types';

jest.mock('../../../lib/supabase', () => {
  return { supabase: { from: jest.fn() } };
});

const mockedFrom = supabase.from as unknown as jest.Mock;

const sampleRow: Transaction = {
  id: 'txn-1',
  user_id: 'user-1',
  type: 'expense',
  amount: 50,
  currency: 'EGP',
  category_slug: 'food',
  note: 'coffee',
  raw_text: 'spent 50 on coffee',
  source: 'text',
  status: 'confirmed',
  confidence: 0.9,
  occurred_at: '2026-06-02T10:00:00.000Z',
  account_id: null,
  created_at: '2026-06-02T10:00:01.000Z',
};

const newRow: NewTransaction = {
  user_id: 'user-1',
  type: 'expense',
  amount: 50,
  currency: 'EGP',
  category_slug: 'food',
  note: 'coffee',
  raw_text: 'spent 50 on coffee',
  source: 'text',
  status: 'confirmed',
  confidence: 0.9,
  occurred_at: '2026-06-02T10:00:00.000Z',
};

afterEach(() => jest.clearAllMocks());

describe('insertTransaction', () => {
  it('inserts and returns the created row', async () => {
    const single = jest.fn().mockResolvedValue({ data: sampleRow, error: null });
    const select = jest.fn().mockReturnValue({ single });
    const insert = jest.fn().mockReturnValue({ select });
    mockedFrom.mockReturnValue({ insert });

    const result = await insertTransaction(newRow);

    expect(mockedFrom).toHaveBeenCalledWith('transactions');
    expect(insert).toHaveBeenCalledWith(newRow);
    expect(select).toHaveBeenCalled();
    expect(result).toEqual(sampleRow);
  });

  it('throws when supabase returns an error', async () => {
    const single = jest.fn().mockResolvedValue({ data: null, error: { message: 'boom' } });
    const select = jest.fn().mockReturnValue({ single });
    const insert = jest.fn().mockReturnValue({ select });
    mockedFrom.mockReturnValue({ insert });

    await expect(insertTransaction(newRow)).rejects.toThrow('boom');
  });
});

describe('updateTransaction', () => {
  it('updates by id and returns the row', async () => {
    const single = jest.fn().mockResolvedValue({ data: sampleRow, error: null });
    const select = jest.fn().mockReturnValue({ single });
    const eq = jest.fn().mockReturnValue({ select });
    const update = jest.fn().mockReturnValue({ eq });
    mockedFrom.mockReturnValue({ update });

    const result = await updateTransaction('txn-1', { note: 'tea' });

    expect(update).toHaveBeenCalledWith({ note: 'tea' });
    expect(eq).toHaveBeenCalledWith('id', 'txn-1');
    expect(result).toEqual(sampleRow);
  });

  it('throws on error', async () => {
    const single = jest.fn().mockResolvedValue({ data: null, error: { message: 'no row' } });
    const select = jest.fn().mockReturnValue({ single });
    const eq = jest.fn().mockReturnValue({ select });
    const update = jest.fn().mockReturnValue({ eq });
    mockedFrom.mockReturnValue({ update });

    await expect(updateTransaction('txn-1', { note: 'tea' })).rejects.toThrow('no row');
  });
});

describe('deleteTransaction', () => {
  it('deletes by id', async () => {
    const eq = jest.fn().mockResolvedValue({ error: null });
    const del = jest.fn().mockReturnValue({ eq });
    mockedFrom.mockReturnValue({ delete: del });

    await deleteTransaction('txn-1');

    expect(del).toHaveBeenCalled();
    expect(eq).toHaveBeenCalledWith('id', 'txn-1');
  });

  it('throws on error', async () => {
    const eq = jest.fn().mockResolvedValue({ error: { message: 'denied' } });
    const del = jest.fn().mockReturnValue({ eq });
    mockedFrom.mockReturnValue({ delete: del });

    await expect(deleteTransaction('txn-1')).rejects.toThrow('denied');
  });
});

/**
 * A chainable PostgREST-style query mock: every filter/order call returns the
 * same builder and records itself; `range(a, b)` resolves with `pages[n]`.
 */
function queryMock(pages: { data: unknown; error: unknown }[]) {
  const calls: [string, unknown[]][] = [];
  let n = 0;
  const builder: Record<string, jest.Mock> = {};
  for (const m of ['select', 'eq', 'in', 'gte', 'lt', 'order']) {
    builder[m] = jest.fn((...args: unknown[]) => {
      calls.push([m, args]);
      return builder;
    });
  }
  builder.range = jest.fn((...args: unknown[]) => {
    calls.push(['range', args]);
    return Promise.resolve(pages[Math.min(n++, pages.length - 1)]);
  });
  mockedFrom.mockReturnValue(builder);
  return { builder, calls };
}

const rowsN = (count: number, start = 0): Transaction[] =>
  Array.from({ length: count }, (_, i) => ({ ...sampleRow, id: `txn-${start + i}` }));

describe('listTransactions', () => {
  it('orders by occurred_at desc, then id desc (a total order for paging)', async () => {
    const { builder } = queryMock([{ data: [sampleRow], error: null }]);

    const result = await listTransactions({});

    expect(mockedFrom).toHaveBeenCalledWith('transactions');
    expect(builder.select).toHaveBeenCalledWith('*');
    expect(builder.order).toHaveBeenNthCalledWith(1, 'occurred_at', { ascending: false });
    expect(builder.order).toHaveBeenNthCalledWith(2, 'id', { ascending: false });
    expect(builder.range).toHaveBeenCalledWith(0, 999);
    expect(result).toEqual([sampleRow]);
  });

  it('applies category_slug, status, from and to filters', async () => {
    const { builder } = queryMock([{ data: [], error: null }]);

    await listTransactions({
      category_slug: 'food',
      status: 'confirmed',
      from: '2026-06-01T00:00:00.000Z',
      to: '2026-07-01T00:00:00.000Z',
    });

    expect(builder.eq).toHaveBeenCalledWith('category_slug', 'food');
    expect(builder.eq).toHaveBeenCalledWith('status', 'confirmed');
    expect(builder.gte).toHaveBeenCalledWith('occurred_at', '2026-06-01T00:00:00.000Z');
    expect(builder.lt).toHaveBeenCalledWith('occurred_at', '2026-07-01T00:00:00.000Z');
  });

  it('filters by transaction type when provided', async () => {
    const { builder } = queryMock([{ data: [], error: null }]);

    await listTransactions({ type: 'income' });

    expect(builder.eq).toHaveBeenCalledWith('type', 'income');
  });

  it('returns ALL rows past the 1,000-row server cap: 1,000 + 1,000 + 250 = 2,250 rows in 3 pages', async () => {
    const { builder } = queryMock([
      { data: rowsN(1000, 0), error: null },
      { data: rowsN(1000, 1000), error: null },
      { data: rowsN(250, 2000), error: null },
    ]);

    const result = await listTransactions({ status: 'confirmed' });

    expect(result).toHaveLength(2250);
    expect(new Set(result.map((r) => r.id)).size).toBe(2250);
    expect(builder.range.mock.calls).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ]);
  });

  it('stops after a short first page (one request for a small list)', async () => {
    const { builder } = queryMock([{ data: rowsN(3), error: null }]);
    const result = await listTransactions({});
    expect(result).toHaveLength(3);
    expect(builder.range).toHaveBeenCalledTimes(1);
  });

  it('exactly 1,000 rows: asks once more, gets an empty page, returns 1,000', async () => {
    const { builder } = queryMock([
      { data: rowsN(1000), error: null },
      { data: [], error: null },
    ]);
    const result = await listTransactions({});
    expect(result).toHaveLength(1000);
    expect(builder.range).toHaveBeenCalledTimes(2);
  });

  it('an empty category list matches nothing without a request', async () => {
    expect(await listTransactions({ category_slugs: [] })).toEqual([]);
    expect(mockedFrom).not.toHaveBeenCalled();
  });

  it('throws on error (on any page)', async () => {
    queryMock([
      { data: rowsN(1000), error: null },
      { data: null, error: { message: 'rls' } },
    ]);

    await expect(listTransactions({})).rejects.toThrow('rls');
  });
});

describe('firstTransactionAt', () => {
  function oneRowMock(result: { data: unknown; error: unknown }) {
    const b: Record<string, jest.Mock> = {};
    for (const m of ['select', 'eq', 'order']) b[m] = jest.fn(() => b);
    b.limit = jest.fn(() => Promise.resolve(result));
    mockedFrom.mockReturnValue(b);
    return b;
  }

  it('asks for the single oldest confirmed row of the type in the category', async () => {
    const b = oneRowMock({ data: [{ occurred_at: '2025-03-04T10:00:00Z' }], error: null });
    expect(await firstTransactionAt('food', 'expense')).toBe('2025-03-04T10:00:00Z');
    expect(b.select).toHaveBeenCalledWith('occurred_at');
    expect(b.eq).toHaveBeenCalledWith('category_slug', 'food');
    expect(b.eq).toHaveBeenCalledWith('type', 'expense');
    expect(b.eq).toHaveBeenCalledWith('status', 'confirmed');
    expect(b.order).toHaveBeenCalledWith('occurred_at', { ascending: true });
    expect(b.limit).toHaveBeenCalledWith(1);
  });

  it('null when the category has no rows; throws on error', async () => {
    oneRowMock({ data: [], error: null });
    expect(await firstTransactionAt('food', 'expense')).toBeNull();
    oneRowMock({ data: null, error: { message: 'rls' } });
    await expect(firstTransactionAt('food', 'expense')).rejects.toThrow('rls');
  });
});
