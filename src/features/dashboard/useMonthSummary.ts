import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTransactions } from '../transactions/useTransactions';
import { summarize, notCountedTotals, type NotCounted, type Summary } from './summary';
import { useFlaggedHistory } from '../categories/useFlaggedHistory';
import { useCategoriesVersion } from '../categories/useCategoriesVersion';
import { gainTransactions, balancesAsOf } from '../categories/gains';
import { monthRange, addMonth, currentMonthKey, type MonthKey } from './monthRange';
import { useMonthStart } from './MonthStartProvider';
import { useHiddenCategories } from '../categories/HiddenCategoriesProvider';
import type { Transaction } from '../../types';

const NO_EXCLUSIONS: ReadonlySet<string> = new Set();

export interface UseMonthSummaryResult {
  monthKey: MonthKey;
  summary: Summary;
  /** "Don't count in totals" money this month; null when there is none. */
  notCounted: NotCounted | null;
  /** The month's REAL rows (flagged categories included) — for lists. */
  transactions: Transaction[];
  loading: boolean;
  error: Error | null;
  refresh: () => Promise<void>;
  prevMonth: () => void;
  nextMonth: () => void;
  /** Jump straight to a specific month. */
  goToMonth: (m: MonthKey) => void;
}

/**
 * Loads the given month's confirmed transactions and folds them through
 * summarize(). `initialMonth` defaults to the current calendar month.
 * `includeNotCounted` (the dashboard switch) counts "Don't count in totals"
 * categories at face value instead of applying their rules.
 */
export function useMonthSummary(
  initialMonth?: MonthKey,
  { includeNotCounted = false }: { includeNotCounted?: boolean } = {},
): UseMonthSummaryResult {
  const { startDay } = useMonthStart();
  const [monthKey, setMonthKey] = useState<MonthKey>(
    () => initialMonth ?? currentMonthKey(new Date(), startDay)
  );

  // When the start-of-month day changes (e.g. loaded from storage, or the user
  // edits it), snap to the current financial month — but only if the user hasn't
  // navigated to a specific month and no explicit initialMonth was given.
  const userNavigated = useRef(false);
  useEffect(() => {
    if (!initialMonth && !userNavigated.current) {
      setMonthKey(currentMonthKey(new Date(), startDay));
    }
  }, [startDay, initialMonth]);

  const filter = useMemo(() => {
    const { from, to } = monthRange(monthKey, startDay);
    return { from, to, status: 'confirmed' as const };
  }, [monthKey, startDay]);

  const { data, loading, error, refresh: refreshMonth } = useTransactions(filter);

  // Gains on "Don't count in totals" categories depend on their full history,
  // not just this month's rows — fetched separately (no request when none).
  const history = useFlaggedHistory();
  const refreshHistory = history.refresh;
  const refresh = useCallback(async () => {
    await Promise.all([refreshMonth(), refreshHistory()]);
  }, [refreshMonth, refreshHistory]);

  // Flag toggles live in the category registry, not in `data`.
  const categoriesVersion = useCategoriesVersion();
  const { hidden } = useHiddenCategories();
  const monthGains = useMemo(
    () => gainTransactions(history.data, { from: filter.from, to: filter.to }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [history.data, filter.from, filter.to, categoriesVersion],
  );
  // OFF (default): the "Don't count in totals" rules + recognised gain.
  // ON: raw face-value totals, as before the feature (no gain rows — the
  // returns themselves already count as income).
  const summary = useMemo(
    () =>
      includeNotCounted
        ? summarize(data, hidden, NO_EXCLUSIONS)
        : summarize([...data, ...monthGains], hidden),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, monthGains, hidden, categoriesVersion, includeNotCounted],
  );
  const notCounted = useMemo(
    () => {
      const { invested, toPay } = balancesAsOf(history.data, filter.to);
      return notCountedTotals(data, { hidden, gains: monthGains, invested, toPay });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, monthGains, hidden, history.data, filter.to, categoriesVersion],
  );

  const prevMonth = useCallback(() => { userNavigated.current = true; setMonthKey((k) => addMonth(k, -1)); }, []);
  const nextMonth = useCallback(() => { userNavigated.current = true; setMonthKey((k) => addMonth(k, 1)); }, []);
  const goToMonth = useCallback((m: MonthKey) => { userNavigated.current = true; setMonthKey(m); }, []);

  return {
    monthKey,
    summary,
    notCounted,
    transactions: data,
    loading,
    error,
    refresh,
    prevMonth,
    nextMonth,
    goToMonth,
  };
}
