// src/lib/loanMoney.ts — THE rule for lent money in totals (§12 "Loan money is
// never spending or income"). Every total in the app goes through
// countsInTotals() (src/lib/categories.ts), which calls isLoanMoney() first —
// before the "Don't count in totals" set is consulted — so not even the
// "Include not-counted" switch can pull loan money back in. The few paths that
// don't use countsInTotals (gain recognition, the "Not counted" card, the
// category view) call isLoanMoney() directly; src/features/loans/__tests__/
// loanExclusion.test.ts runs a loan row through every one of them.
//
// The server's daily budget check mirrors this in
// supabase/functions/_shared/loanMoney.ts — keep the two identical.
import type { Transaction } from '../types';

export type LoanFields = Pick<Transaction, 'loan_id' | 'loan_role'>;

/**
 * True for a transaction that is loan money: the money lent, money paid back,
 * and the balance-neutral offset of a forgiveness. False for ordinary rows and
 * for the forgiveness expense itself — forgiven money IS spending.
 */
export function isLoanMoney(t: LoanFields): boolean {
  return t.loan_id != null && t.loan_role !== 'forgive';
}

/**
 * Rows that no list shows: one side of a paired internal transfer, and the
 * forgiveness offset (it only exists to keep the account balance unchanged).
 */
export function hiddenFromLists(
  t: Pick<Transaction, 'is_internal_transfer' | 'loan_role'>,
): boolean {
  return t.is_internal_transfer === true || t.loan_role === 'forgive_offset';
}
