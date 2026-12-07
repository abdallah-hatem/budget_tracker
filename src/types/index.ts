// src/types/index.ts — shared domain types (source of truth; do not redefine elsewhere).

export type TxnType = 'expense' | 'income';
export type TxnSource = 'voice' | 'text' | 'sms';
export type TxnStatus = 'pending' | 'confirmed';
export type CategoryKind = 'expense' | 'income';
export type Locale = 'ar' | 'en';

export interface Category {
  slug: string;
  name_en: string;
  name_ar: string;
  kind: CategoryKind;
  icon: string;
  color: string;
  sort_order: number;
  /** Owner of a custom category. Absent/null on the built-in (global) ones. */
  user_id?: string | null;
  /**
   * "Don't count in totals": money that is moved, not spent or earned (e.g. an
   * investment). Its transactions stay in every list but are left out of
   * totals, stats, budgets and the widget. Custom categories only.
   */
  exclude_from_totals?: boolean;
  /**
   * "Count profit as income" — only meaningful with `exclude_from_totals`.
   * true/absent (default): money back above what was paid in counts as income.
   * false: nothing in the category is ever income (e.g. a savings circle).
   */
  count_gain?: boolean;
}

export interface Transaction {
  id: string;
  user_id: string;
  type: TxnType;
  amount: number;
  currency: string;
  category_slug: string;
  note: string | null;
  raw_text: string | null;
  source: TxnSource;
  status: TxnStatus;
  confidence: number | null;
  account_id: string | null;
  /** Bank SMS reference, retained so mirrored Instapay rows can be paired. */
  transfer_reference?: string | null;
  /** Matched internal transfer rows are excluded from financial totals. */
  is_internal_transfer?: boolean;
  /**
   * CLIENT-ONLY, never stored: marks a synthetic income row carrying the gain
   * recognised on a "Don't count in totals" category (see
   * src/features/categories/gains.ts). Fed to aggregators, never to lists.
   */
  is_recognized_gain?: boolean;
  occurred_at: string;
  created_at: string;
}

export interface Account {
  id: string;
  user_id: string;
  name: string;
  opening_balance: number;
  is_default: boolean;
  currency: string;
  created_at: string;
}

// Row shape returned by the account_balances view.
export interface AccountBalance extends Account {
  balance: number;
}

export type NewAccount = Pick<Account, 'name' | 'opening_balance' | 'is_default'>;

export interface ParsedTransaction {
  type: TxnType;
  amount: number;
  currency: string;
  category_slug: string;
  note: string;
  confidence: number;
  occurred_at?: string;
}

// account_id is optional on insert — the DB trigger fills it from the user's
// default account when omitted; callers may still set it explicitly.
export type NewTransaction = Omit<
  Transaction,
  | 'id'
  | 'created_at'
  | 'account_id'
  | 'transfer_reference'
  | 'is_internal_transfer'
  | 'is_recognized_gain'
> & {
  account_id?: string | null;
};
