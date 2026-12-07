import { renderHook, waitFor } from '@testing-library/react-native';
import { clearCategoryHistoryCache, useCategoryHistory } from '../useCategoryHistory';
import { monthRange } from '../../dashboard/monthRange';

jest.mock('../../transactions/api', () => ({
  listTransactions: jest.fn(),
  firstTransactionAt: jest.fn(),
}));
jest.mock('../../budgets/api', () => ({
  listBudgets: jest.fn(),
}));

import { firstTransactionAt, listTransactions } from '../../transactions/api';
import { listBudgets } from '../../budgets/api';

const mockList = listTransactions as jest.Mock;
const mockFirst = firstTransactionAt as jest.Mock;
const mockBudgets = listBudgets as jest.Mock;

const args = { slug: 'food', year: 2026, startDay: 25, ready: true, flagged: false, mainType: 'expense' as const };

beforeEach(() => {
  clearCategoryHistoryCache();
  jest.clearAllMocks();
  mockList.mockResolvedValue([]);
  mockFirst.mockResolvedValue('2025-03-04T10:00:00.000Z');
  mockBudgets.mockResolvedValue([]);
});

describe('useCategoryHistory', () => {
  it('fetches nothing until the start-of-month day is ready', async () => {
    const { result } = renderHook(() => useCategoryHistory({ ...args, ready: false }));
    await waitFor(() => expect(mockBudgets).toHaveBeenCalled());
    expect(mockList).not.toHaveBeenCalled();
    expect(result.current.loading).toBe(true);
  });

  it('a normal category asks only for the shown year + the December before (with its start day)', async () => {
    const { result } = renderHook(() => useCategoryHistory(args));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mockList).toHaveBeenCalledWith({
      category_slug: 'food',
      status: 'confirmed',
      from: monthRange({ year: 2025, month: 11 }, 25).from,
      to: monthRange({ year: 2026, month: 11 }, 25).to,
    });
    expect(mockFirst).toHaveBeenCalledWith('food', 'expense');
    expect(result.current.firstAt).toBe('2025-03-04T10:00:00.000Z');
    expect(result.current.hasAny).toBe(true);
  });

  it('a "Don\'t count in totals" category gets its full history (gains need it) and no first-row query', async () => {
    const { result } = renderHook(() => useCategoryHistory({ ...args, slug: 'c_inv', flagged: true }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mockList).toHaveBeenCalledWith({ category_slug: 'c_inv', status: 'confirmed' });
    expect(mockFirst).not.toHaveBeenCalled();
    expect(result.current.firstAt).toBeUndefined();
  });

  it('the year screen and the month screen on top of it share one request', async () => {
    const a = renderHook(() => useCategoryHistory(args));
    const b = renderHook(() => useCategoryHistory(args));
    await waitFor(() => expect(a.result.current.loading).toBe(false));
    await waitFor(() => expect(b.result.current.loading).toBe(false));
    expect(mockList).toHaveBeenCalledTimes(1);
    expect(mockFirst).toHaveBeenCalledTimes(1);
  });
});
