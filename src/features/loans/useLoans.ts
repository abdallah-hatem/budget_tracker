import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { listLoans, listLoanTransactions } from './api';
import { listAccountBalances } from '../accounts/api';
import { computeLoans, groupLoans, summarizeLoans, type LoanGroups, type LoansSummary, type LoanView } from './math';
import { setLoanNames } from './loanNames';
import { useRefetchOnTxnChange } from '../sync/dataSync';
import type { AccountBalance, Loan, Transaction } from '../../types';

export interface UseLoansResult {
  views: LoanView[];
  groups: LoanGroups;
  summary: LoansSummary;
  accounts: AccountBalance[];
  /** The "today" the tags were worked out for (read at each refresh). */
  today: Date;
  loading: boolean;
  error: Error | null;
  refresh: () => Promise<void>;
}

/**
 * Every loan with its confirmed transactions, folded through the pure rules
 * in math.ts. "Today" is read at each refresh, so tags move with the clock.
 */
export function useLoans(): UseLoansResult {
  const [loans, setLoans] = useState<Loan[]>([]);
  const [txns, setTxns] = useState<Transaction[]>([]);
  const [accounts, setAccounts] = useState<AccountBalance[]>([]);
  const [today, setToday] = useState(() => new Date());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const req = useRef(0);

  const refresh = useCallback(async () => {
    const my = ++req.current;
    setLoading(true);
    try {
      const [l, tx, acc] = await Promise.all([
        listLoans(),
        listLoanTransactions(),
        listAccountBalances().catch(() => [] as AccountBalance[]),
      ]);
      if (my !== req.current) return;
      setLoans(l);
      setTxns(tx);
      setAccounts(acc);
      setToday(new Date());
      setLoanNames(l);
      setError(null);
    } catch (e) {
      if (my === req.current) setError(e instanceof Error ? e : new Error(String(e)));
    } finally {
      if (my === req.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);
  useRefetchOnTxnChange(() => void refresh());

  const views = useMemo(() => computeLoans(loans, txns, today), [loans, txns, today]);
  const groups = useMemo(() => groupLoans(views), [views]);
  const summary = useMemo(() => summarizeLoans(views), [views]);

  return { views, groups, summary, accounts, today, loading, error, refresh };
}
