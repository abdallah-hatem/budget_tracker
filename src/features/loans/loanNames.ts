/**
 * A tiny loan-id → friend-name store so a transaction row can read
 * "Loan to Omar" without each list fetching the loans. Filled by useLoans()
 * and, lazily, the first time a loan row renders before the Loans screen was
 * ever opened. useSyncExternalStore-compatible.
 */
import { useEffect, useSyncExternalStore } from 'react';
import type { Loan } from '../../types';

let names = new Map<string, string>();
let version = 0;
let loading: Promise<void> | null = null;
const tried = new Set<string>();
const listeners = new Set<() => void>();

function emit(): void {
  version += 1;
  listeners.forEach((l) => l());
}

export function setLoanNames(loans: Pick<Loan, 'id' | 'name'>[]): void {
  names = new Map(loans.map((l) => [l.id, l.name]));
  emit();
}

export function clearLoanNames(): void {
  names = new Map();
  tried.clear();
  emit();
}

export function loanName(id: string): string | undefined {
  return names.get(id);
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** (Re)load every loan name — once per unknown id, never while loading. */
async function ensureLoaded(id: string): Promise<void> {
  if (tried.has(id) || loading) return loading ?? undefined;
  tried.add(id);
  loading = (async () => {
    try {
      // Required lazily so rows without a loan never load the client.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { listLoans } = require('./api') as typeof import('./api');
      setLoanNames(await listLoans());
    } catch {
      /* the row falls back to "Loan" */
    } finally {
      loading = null;
    }
  })();
  return loading;
}

/** The friend's name for a loan row (undefined until known / for non-loan rows). */
export function useLoanName(loanId: string | null | undefined): string | undefined {
  useSyncExternalStore(subscribe, () => version, () => version);
  useEffect(() => {
    if (loanId && !names.has(loanId)) void ensureLoaded(loanId);
  }, [loanId]);
  return loanId ? names.get(loanId) : undefined;
}
