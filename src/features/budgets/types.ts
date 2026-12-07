export type BudgetScope = 'overall' | 'category';
export type BudgetPeriod = 'monthly' | 'weekly';

export interface Budget {
  id: string;
  user_id: string;
  scope: BudgetScope;
  /** null when scope is 'overall'. */
  category_slug: string | null;
  period: BudgetPeriod;
  amount: number;
  warn_pct: number;
  /** When the budget was created (ISO). It applies from that financial month on. */
  created_at?: string;
}

export type NewBudget = Pick<
  Budget,
  'scope' | 'category_slug' | 'period' | 'amount' | 'warn_pct'
>;

/** The active UTC cycle used to place the time marker on a budget rail. */
export interface BudgetCycle {
  start: string;
  end: string;
  /** 0 at cycle start, 1 at cycle end. */
  elapsedFraction: number;
}

export interface BudgetProgress {
  budget: Budget;
  spent: number;
  /** Can exceed 100 when overspent; the bar clamps its own width. */
  pct: number;
  /** Never negative. */
  remaining: number;
  tone: 'ok' | 'warn' | 'over';
  /** Present for progress returned by useBudgets; optional for pure/test fixtures. */
  cycle?: BudgetCycle;
}
