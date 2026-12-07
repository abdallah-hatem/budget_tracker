import { supabase } from '../../lib/supabase';
import type { NewTransaction, Transaction, TxnStatus, TxnType } from '../../types';

// Canonical filter shape (consumed by M6's useTransactions / useMonthSummary).
export interface TransactionFilter {
  from?: string;          // ISO-8601, inclusive lower bound on occurred_at
  to?: string;            // ISO-8601, exclusive upper bound on occurred_at
  category_slug?: string;
  /** Restrict to any of these categories (an empty list matches nothing). */
  category_slugs?: string[];
  status?: TxnStatus;
  type?: TxnType;         // 'expense' | 'income'
}

export async function insertTransaction(row: NewTransaction): Promise<Transaction> {
  const { data, error } = await supabase
    .from('transactions')
    .insert(row)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as Transaction;
}

/** Insert several transactions at once (one utterance -> several items). */
export async function insertTransactions(
  rows: NewTransaction[],
): Promise<Transaction[]> {
  const { data, error } = await supabase
    .from('transactions')
    .insert(rows)
    .select();
  if (error) throw new Error(error.message);
  return (data ?? []) as Transaction[];
}

export async function updateTransaction(
  id: string,
  patch: Partial<NewTransaction>,
): Promise<Transaction> {
  const { data, error } = await supabase
    .from('transactions')
    .update(patch)
    .eq('id', id)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as Transaction;
}

/**
 * Confirm several pending transactions in one round-trip.
 *
 * Targets explicit ids rather than "every row where status = 'pending'", so a
 * message that arrives between the list rendering and the button being tapped
 * is never silently confirmed — the user only ever confirms what they saw.
 * The status filter keeps a row that changed in the meantime (edited on another
 * device, rejected from a notification action) from being clobbered.
 *
 * Returns the rows actually confirmed, which may be fewer than `ids`.
 */
export async function confirmTransactions(ids: string[]): Promise<Transaction[]> {
  if (ids.length === 0) return [];
  const { data, error } = await supabase
    .from('transactions')
    .update({ status: 'confirmed' })
    .in('id', ids)
    .eq('status', 'pending')
    .select();
  if (error) throw new Error(error.message);
  return (data ?? []) as Transaction[];
}

export async function deleteTransaction(id: string): Promise<void> {
  const { error } = await supabase.from('transactions').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

/**
 * Delete a row ONLY while it is still pending (a notification "Reject" that
 * may run late, after the user already confirmed or linked the row in the
 * app). Returns false when nothing matched — the caller then drops the action
 * rather than retrying it forever.
 */
export async function deletePendingTransaction(id: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('transactions')
    .delete()
    .eq('id', id)
    .eq('status', 'pending')
    .select('id');
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

/** Update a row ONLY while it is still pending (a notification quick action). False when nothing matched. */
export async function updatePendingTransaction(
  id: string,
  patch: Partial<NewTransaction>,
): Promise<boolean> {
  const { data, error } = await supabase
    .from('transactions')
    .update(patch)
    .eq('id', id)
    .eq('status', 'pending')
    .select('id');
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

/**
 * PostgREST caps every response at `max_rows` (1000 on Supabase), silently.
 * Lists are therefore read page by page until a short page comes back.
 */
export const LIST_PAGE_SIZE = 1000;

export async function listTransactions(
  filter: TransactionFilter,
): Promise<Transaction[]> {
  if (filter.category_slugs && filter.category_slugs.length === 0) return [];
  const page = (offset: number) => {
    let query = supabase.from('transactions').select('*');
    if (filter.category_slug) {
      query = query.eq('category_slug', filter.category_slug);
    }
    if (filter.category_slugs) {
      query = query.in('category_slug', filter.category_slugs);
    }
    if (filter.type) {
      query = query.eq('type', filter.type);
    }
    if (filter.status) {
      query = query.eq('status', filter.status);
    }
    if (filter.from) {
      query = query.gte('occurred_at', filter.from);
    }
    if (filter.to) {
      query = query.lt('occurred_at', filter.to);
    }
    // A total order (occurred_at, then id) so pages never overlap or skip rows.
    return query
      .order('occurred_at', { ascending: false })
      .order('id', { ascending: false })
      .range(offset, offset + LIST_PAGE_SIZE - 1);
  };

  const all: Transaction[] = [];
  for (let offset = 0; ; offset += LIST_PAGE_SIZE) {
    const { data, error } = await page(offset);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as Transaction[];
    all.push(...rows);
    if (rows.length < LIST_PAGE_SIZE) return all;
  }
}

/**
 * The earliest confirmed transaction of `type` in a category (its occurred_at),
 * or null. One row, so a screen can know "since when" without the full history.
 */
export async function firstTransactionAt(
  categorySlug: string,
  type: TxnType,
): Promise<string | null> {
  const { data, error } = await supabase
    .from('transactions')
    .select('occurred_at')
    .eq('category_slug', categorySlug)
    .eq('type', type)
    .eq('status', 'confirmed')
    .order('occurred_at', { ascending: true })
    .limit(1);
  if (error) throw new Error(error.message);
  const row = (data ?? [])[0] as { occurred_at: string } | undefined;
  return row?.occurred_at ?? null;
}

/** Fetch one transaction by id (null if it no longer exists, e.g. just deleted). */
export async function getTransaction(id: string): Promise<Transaction | null> {
  const { data, error } = await supabase
    .from('transactions')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as Transaction) ?? null;
}
