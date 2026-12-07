import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTransactions } from '../transactions/useTransactions';
import { useRefetchOnTxnChange } from '../sync/dataSync';
import { listBudgets } from '../budgets/api';
import type { Budget } from '../budgets/types';
import { pickMonthlyBudget } from './compute';
import type { Transaction } from '../../types';

/**
 * The category's FULL confirmed history (one request; every year, the month
 * before January, the first-transaction month and gain recognition all need
 * it) plus its monthly budget. Refetches when a transaction changes anywhere.
 */
export function useCategoryHistory(slug: string): {
  txns: Transaction[];
  budget: Budget | null;
  loading: boolean;
  refresh: () => Promise<void>;
} {
  const filter = useMemo(() => ({ category_slug: slug, status: 'confirmed' as const }), [slug]);
  const { data, loading, refresh: refreshTxns } = useTransactions(filter);
  const [budgets, setBudgets] = useState<Budget[]>([]);

  const loadBudgets = useCallback(async () => {
    try {
      setBudgets(await listBudgets());
    } catch {
      // Best-effort: without budgets the screen just omits the budget lines.
      setBudgets([]);
    }
  }, []);

  useEffect(() => {
    void loadBudgets();
  }, [loadBudgets]);

  const refresh = useCallback(async () => {
    await Promise.all([refreshTxns(), loadBudgets()]);
  }, [refreshTxns, loadBudgets]);
  useRefetchOnTxnChange(refresh);

  const budget = useMemo(() => pickMonthlyBudget(budgets, slug), [budgets, slug]);
  return { txns: data, budget, loading, refresh };
}
