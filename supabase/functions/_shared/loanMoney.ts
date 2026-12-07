// Server mirror of src/lib/loanMoney.ts — keep the two identical.
// Lent money and money paid back are never spending or income (§12): a row
// linked to a loan never counts toward a budget, an alert or an insight. The
// one exception is the forgiveness expense (loan_role "forgive"), which IS
// ordinary spending in the category the user picked.

export interface LoanFields {
  loan_id?: string | null;
  loan_role?: string | null;
}

/** True for loan money: lent, paid back, or the balance-neutral forgive offset. */
export function isLoanMoney(t: LoanFields): boolean {
  return t.loan_id != null && t.loan_role !== "forgive";
}

/** Drop loan money from rows read for a budget or an insight. */
export function withoutLoanMoney<T extends LoanFields>(rows: T[]): T[] {
  return rows.filter((r) => !isLoanMoney(r));
}
