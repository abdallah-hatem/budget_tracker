import { renderHook, waitFor, act } from '@testing-library/react-native';
import { useMonthSummary } from './useMonthSummary';
import type { Transaction } from '../../types';
import { setCustomCategories, clearCustomCategories } from '../../lib/categories';

jest.mock('../transactions/api', () => ({
  listTransactions: jest.fn(),
}));
import { listTransactions } from '../transactions/api';
const mockList = listTransactions as jest.MockedFunction<typeof listTransactions>;

// monthRange bounds are LOCAL midnight as a UTC instant — build expectations the
// same way so the test is timezone-independent.
const localMidnight = (y: number, m: number, d: number) => new Date(y, m, d).toISOString();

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
    status: 'confirmed',
    confidence: null,
    occurred_at: over.occurred_at ?? '2026-06-10T00:00:00.000Z',
    account_id: null,
    created_at: '2026-06-10T00:00:00.000Z',
  };
}

describe('useMonthSummary', () => {
  beforeEach(() => mockList.mockReset());

  it('summarizes the loaded month and requests a confirmed-only month range', async () => {
    mockList.mockResolvedValueOnce([
      tx({ id: 'a', type: 'income', amount: 1000, category_slug: 'salary' }),
      tx({ id: 'b', type: 'expense', amount: 250, category_slug: 'food' }),
    ]);

    const { result } = renderHook(() =>
      useMonthSummary({ year: 2026, month: 5 })
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.summary).toEqual({
      income: 1000,
      expense: 250,
      net: 750,
      expenseByCategory: [{ slug: 'food', total: 250 }],
      incomeByCategory: [{ slug: 'salary', total: 1000 }],
    });
    // Confirmed-only, June 2026 half-open range at LOCAL midnight.
    expect(mockList).toHaveBeenCalledWith({
      from: localMidnight(2026, 5, 1),
      to: localMidnight(2026, 6, 1),
      status: 'confirmed',
    });
  });

  it('navigates to the previous month and re-queries', async () => {
    mockList.mockResolvedValue([]);
    const { result } = renderHook(() =>
      useMonthSummary({ year: 2026, month: 5 })
    );
    await waitFor(() => expect(result.current.loading).toBe(false));

    act(() => result.current.prevMonth());

    await waitFor(() =>
      expect(mockList).toHaveBeenLastCalledWith({
        from: localMidnight(2026, 4, 1),
        to: localMidnight(2026, 5, 1),
        status: 'confirmed',
      })
    );
    expect(result.current.monthKey).toEqual({ year: 2026, month: 4 });
  });

  it("keeps a \"Don't count in totals\" row in the list data but out of the summary", async () => {
    setCustomCategories([
      {
        slug: 'c_invest', name_en: 'Invest', name_ar: 'Invest', kind: 'expense',
        icon: 'cash', color: '#123456', sort_order: 1000, user_id: 'u1', exclude_from_totals: true,
      },
    ]);
    try {
      mockList.mockImplementation(async () => [
        tx({ id: 'inv', type: 'expense', amount: 100000, category_slug: 'c_invest' }),
        tx({ id: 'b', type: 'expense', amount: 250, category_slug: 'food' }),
      ]);
      const { result } = renderHook(() => useMonthSummary({ year: 2026, month: 5 }));
      await waitFor(() => expect(result.current.loading).toBe(false));

      expect(result.current.transactions.map((t) => t.id)).toEqual(['inv', 'b']);
      expect(result.current.summary.expense).toBe(250);
      expect(result.current.summary.expenseByCategory).toEqual([{ slug: 'food', total: 250 }]);
      await waitFor(() =>
        expect(result.current.notCounted).toEqual({ out: 100000, back: 0, gain: 0, invested: 100000, toPay: 0 }),
      );
    } finally {
      clearCustomCategories();
    }
  });

  describe('gain recognition + the "Include not-counted" switch', () => {
    // June 2026 month; the 100k was paid in May (outside the month fetch) and
    // 120k came back in June. Only the full-history fetch knows about May.
    const MAY_OUT = tx({ id: 'may-out', type: 'expense', amount: 100000, category_slug: 'c_invest', occurred_at: '2026-05-10T00:00:00.000Z' });
    const JUN_BACK = tx({ id: 'jun-back', type: 'income', amount: 120000, category_slug: 'c_invest', occurred_at: '2026-06-10T00:00:00.000Z' });
    const JUN_FOOD = tx({ id: 'food', type: 'expense', amount: 250, category_slug: 'food' });
    const JUN_SALARY = tx({ id: 'sal', type: 'income', amount: 1000, category_slug: 'salary' });

    beforeEach(() => {
      setCustomCategories([
        {
          slug: 'c_invest', name_en: 'Invest', name_ar: 'Invest', kind: 'expense',
          icon: 'cash', color: '#123456', sort_order: 1000, user_id: 'u1', exclude_from_totals: true,
        },
      ]);
      mockList.mockImplementation(async (f) =>
        f.category_slugs ? [JUN_BACK, MAY_OUT] : [JUN_BACK, JUN_FOOD, JUN_SALARY],
      );
    });
    afterEach(() => clearCustomCategories());

    it('OFF: fetches the flagged history and counts only the 20k gain as income', async () => {
      const { result } = renderHook(() => useMonthSummary({ year: 2026, month: 5 }));
      await waitFor(() => expect(result.current.summary.income).toBe(21000));
      expect(mockList).toHaveBeenCalledWith({ category_slugs: ['c_invest'], status: 'confirmed' });
      expect(result.current.summary.expense).toBe(250);
      expect(result.current.summary.incomeByCategory).toEqual([
        { slug: 'c_invest', total: 20000 },
        { slug: 'salary', total: 1000 },
      ]);
      expect(result.current.notCounted).toEqual({ out: 0, back: 120000, gain: 20000, invested: 0, toPay: 0 });
      // The list data is the month's real rows only — no synthetic gain row.
      expect(result.current.transactions.map((t) => t.id)).toEqual(['jun-back', 'food', 'sal']);
    });

    it('ON: raw face-value totals, exactly as before the feature (no gain logic)', async () => {
      const { result } = renderHook(() =>
        useMonthSummary({ year: 2026, month: 5 }, { includeNotCounted: true }),
      );
      await waitFor(() => expect(result.current.loading).toBe(false));
      await waitFor(() => expect(result.current.notCounted?.gain).toBe(20000));
      expect(result.current.summary.income).toBe(121000);
      expect(result.current.summary.expense).toBe(250);
      clearCustomCategories();
      const { summarize } = require('./summary');
      expect(result.current.summary).toEqual(summarize([JUN_BACK, JUN_FOOD, JUN_SALARY]));
    });
  });

  it('notCounted is null when the month has no flagged rows', async () => {
    mockList.mockResolvedValueOnce([tx({ id: 'b', amount: 250 })]);
    const { result } = renderHook(() => useMonthSummary({ year: 2026, month: 5 }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.notCounted).toBeNull();
  });
});
