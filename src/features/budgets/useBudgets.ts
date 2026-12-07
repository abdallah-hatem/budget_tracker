import { useCallback, useEffect, useMemo, useState } from 'react';
import { listBudgets } from './api';
import { computeProgress } from './progress';
import { monthlyCycle, weeklyCycle } from './cycles';
import type { Budget, BudgetProgress } from './types';
import { useTransactions } from '@/src/features/transactions/useTransactions';
import { useMonthStart } from '@/src/features/dashboard/MonthStartProvider';
import { useCategoriesVersion } from '@/src/features/categories/useCategoriesVersion';
import { countsInTotals } from '@/src/lib/categories';
import type { Transaction } from '@/src/types';

/**
 * Loads budgets and pairs each with its cycle-to-date spend. Spend counts only
 * CONFIRMED expenses, matching summarize() and the Statistics screen.
 */
export function useBudgets(): {
  progress: BudgetProgress[];
  loading: boolean;
  refresh: () => Promise<void>;
} {
  const { startDay } = useMonthStart();
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [loading, setLoading] = useState(true);

  // State (not a one-shot memo) so refresh() can re-evaluate the cycle
  // windows instead of freezing them at first mount.
  const [now, setNow] = useState(() => new Date());
  const from = useMemo(() => {
    // Fetch from the earlier of the two cycle starts so both are covered.
    const m = monthlyCycle(now, startDay).start;
    const w = weeklyCycle(now).start;
    return (m < w ? m : w).toISOString();
  }, [now, startDay]);

  // No upper bound: the per-budget loop below already excludes transactions
  // before each budget's own cycle start, and a future-dated transaction
  // should still count toward the current cycle.
  const filter = useMemo(() => ({ from, status: 'confirmed' as const }), [from]);
  const { data: txns, refresh: refreshTxns } = useTransactions(filter);

  const refresh = useCallback(async () => {
    setLoading(true);
    setNow(new Date());
    try {
      const [budgetRows] = await Promise.all([listBudgets(), refreshTxns()]);
      setBudgets(budgetRows);
    } catch {
      setBudgets([]);
    } finally {
      setLoading(false);
    }
  }, [refreshTxns]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Keep the marker and remaining-time copy fresh while the Budgets screen is
  // open, without re-fetching budgets or transactions every minute.
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);

  // Recompute when a category's "Don't count in totals" flag changes.
  const categoriesVersion = useCategoriesVersion();
  const progress = useMemo(() => {
    const monthCycle = monthlyCycle(now, startDay);
    const weekCycle = weeklyCycle(now);
    return budgets.map((b) => {
      const cycle = b.period === 'weekly' ? weekCycle : monthCycle;
      const spent = budgetSpend(txns ?? [], b, cycle.start);
      return {
        ...computeProgress(b, spent),
        cycle: {
          start: cycle.start.toISOString(),
          end: cycle.end.toISOString(),
          elapsedFraction: cycle.elapsedFraction,
        },
      };
    });
  }, [budgets, txns, now, startDay, categoriesVersion]);

  return { progress, loading, refresh };
}

/**
 * A budget's spend this cycle: CONFIRMED expenses that count in totals
 * (countsInTotals — no flagged category, no paired transfer, no loan money)
 * dated on/after the cycle start, in the budget's category when it has one.
 * Summed in whole piastres. Pure, so the budget rules unit-test directly.
 */
export function budgetSpend(
  txns: Transaction[],
  budget: Pick<Budget, 'scope' | 'category_slug'>,
  cycleStart: Date,
): number {
  let cents = 0;
  for (const t of txns) {
    if (t.type !== 'expense' || t.status !== 'confirmed' || !countsInTotals(t)) continue;
    if (new Date(t.occurred_at) < cycleStart) continue;
    if (budget.scope === 'category' && t.category_slug !== budget.category_slug) continue;
    cents += Math.round(t.amount * 100);
  }
  return cents / 100;
}
