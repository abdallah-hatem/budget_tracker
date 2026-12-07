import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { firstTransactionAt, listTransactions, type TransactionFilter } from '../transactions/api';
import { useDataSync } from '../sync/dataSync';
import { listBudgets } from '../budgets/api';
import type { Budget } from '../budgets/types';
import { monthRange } from '../dashboard/monthRange';
import { pickMonthlyBudget } from './compute';
import type { Transaction, TxnType } from '../../types';

/**
 * Requests shared by both category screens: the year screen and the month
 * screen stacked on it ask for the same window, so one promise serves both.
 * Entries are tied to the "transactions changed" version — any write makes
 * them stale and the next read refetches.
 */
const cache = new Map<string, { version: number; promise: Promise<unknown> }>();

function cached<T>(key: string, version: number, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && hit.version === version) return hit.promise as Promise<T>;
  const promise = load();
  cache.set(key, { version, promise });
  promise.catch(() => {
    if (cache.get(key)?.promise === promise) cache.delete(key);
  });
  return promise;
}

/** Test hook: forget every shared request. */
export function clearCategoryHistoryCache(): void {
  cache.clear();
}

export interface CategoryHistoryArgs {
  slug: string;
  /** The financial year on screen; the window is its 12 months + the December before. */
  year: number;
  startDay: number;
  /** False until the start-of-month day has been read — nothing is fetched before. */
  ready: boolean;
  /**
   * "Don't count in totals" category: gain recognition needs the FULL history,
   * so the whole category is fetched instead of a window.
   */
  flagged: boolean;
  /** The type whose first row dates the category (expense / income). */
  mainType: TxnType;
}

export interface CategoryHistory {
  /** Rows for the window (or the full history when flagged). */
  txns: Transaction[];
  /** occurred_at of the first main-type row; undefined = derive from txns (flagged). */
  firstAt: string | null | undefined;
  budget: Budget | null;
  /** True until the rows for THIS window have arrived. */
  loading: boolean;
  /** The category has at least one transaction. */
  hasAny: boolean;
}

/**
 * The category's confirmed rows for the shown year (plus the month before it,
 * for "vs previous month"), the date of its first transaction, and its
 * monthly budget. Refetches when a transaction changes anywhere.
 */
export function useCategoryHistory({
  slug,
  year,
  startDay,
  ready,
  flagged,
  mainType,
}: CategoryHistoryArgs): CategoryHistory {
  const { version } = useDataSync();

  const filter: TransactionFilter = useMemo(
    () =>
      flagged
        ? { category_slug: slug, status: 'confirmed' }
        : {
            category_slug: slug,
            status: 'confirmed',
            from: monthRange({ year: year - 1, month: 11 }, startDay).from,
            to: monthRange({ year, month: 11 }, startDay).to,
          },
    [flagged, slug, year, startDay],
  );
  const listKey = `list:${JSON.stringify(filter)}`;
  const firstKey = `first:${slug}:${mainType}`;

  const [rows, setRows] = useState<{ key: string; data: Transaction[] } | null>(null);
  const [first, setFirst] = useState<{ key: string; at: string | null } | null>(null);
  const [budgets, setBudgets] = useState<Budget[]>([]);

  useEffect(() => {
    if (!ready) return;
    let live = true;
    cached(listKey, version, () => listTransactions(filter))
      .then((data) => live && setRows({ key: listKey, data }))
      .catch(() => live && setRows({ key: listKey, data: [] }));
    if (!flagged) {
      cached(firstKey, version, () => firstTransactionAt(slug, mainType))
        .then((at) => live && setFirst({ key: firstKey, at }))
        .catch(() => live && setFirst({ key: firstKey, at: null }));
    }
    return () => {
      live = false;
    };
  }, [ready, listKey, firstKey, filter, flagged, slug, mainType, version]);

  useEffect(() => {
    let live = true;
    listBudgets()
      .then((b) => live && setBudgets(b))
      // Best-effort: without budgets the screen just omits the budget lines.
      .catch(() => live && setBudgets([]));
    return () => {
      live = false;
    };
  }, [version]);

  const txns = rows && rows.key === listKey ? rows.data : [];
  const firstAt = flagged ? undefined : first && first.key === firstKey ? first.at : null;
  const loading = !ready || !rows || rows.key !== listKey || (!flagged && (!first || first.key !== firstKey));
  const budget = useMemo(() => pickMonthlyBudget(budgets, slug), [budgets, slug]);

  return {
    txns,
    firstAt,
    budget,
    loading,
    hasAny: flagged ? txns.length > 0 : firstAt !== null,
  };
}

/**
 * "Now", refreshed whenever the app comes back to the foreground, so a screen
 * left open over midnight / a month boundary moves on with the calendar.
 */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') setNow(new Date());
    });
    return () => sub.remove();
  }, []);
  return now;
}
