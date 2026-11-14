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

export async function listTransactions(
  filter: TransactionFilter,
): Promise<Transaction[]> {
  if (filter.category_slugs && filter.category_slugs.length === 0) return [];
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
  const { data, error } = await query.order('occurred_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as Transaction[];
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
