/**
 * Lent money — the pure rules (docs/specs/2026-12-07-lent-money.md, §8 "Lent
 * money"). No React, no I/O, no clock: `today` is always passed in, so the
 * status tags and ordering can be tested with "today" moving.
 *
 * All money is summed and compared in whole piastres (§3).
 *
 *   still owed = lent − paid back − forgiven, never below 0
 *   a loan is CLOSED when nothing is owed (fully paid back, or forgiven)
 *
 * Only CONFIRMED rows count (§12 rule 2). The forgiveness offset row
 * (`forgive_offset`) never counts here: it only keeps the account balance put.
 */
import { localDayKey } from '../../lib/day';
import type { Loan, Transaction } from '../../types';

export const toCents = (n: number): number => Math.round(n * 100);
export const fromCents = (c: number): number => c / 100;

/** Days the due date may be ahead and still be "due soon" (amber), day 7 included. */
export const DUE_SOON_DAYS = 7;
/** How far back the "pick an existing payment" lists reach (decision 6). */
export const LINK_WINDOW_DAYS = 60;

export type LoanTag =
  | { kind: 'overdue'; days: number }
  | { kind: 'dueToday' }
  | { kind: 'due'; date: string; soon: boolean }
  | { kind: 'noDue' }
  | { kind: 'paid' }
  | { kind: 'forgiven' };

export interface LoanView {
  loan: Loan;
  /** The money-out row (null only if it has gone missing). */
  lend: Transaction | null;
  repayments: Transaction[];
  forgiveness: Transaction | null;
  lentC: number;
  backC: number;
  forgivenC: number;
  owedC: number;
  /** Whole percent of the amount lent that was paid back (99 while 1 piastre is owed). */
  paidPct: number;
  open: boolean;
  /** Local day "YYYY-MM-DD" the loan closed (final repayment / forgiveness), or null. */
  closedDay: string | null;
  /** Local day "YYYY-MM-DD" the money was lent. */
  lentDay: string;
  tag: LoanTag;
  /**
   * No money-out row: a loan left half-created (or its lend row removed
   * outside the app). It owes nothing we can trust, so it is hidden from the
   * lists and the summary instead of being shown as "Paid back".
   */
  broken: boolean;
}

/** Whole calendar days from day key `a` to day key `b` (b − a), DST-safe. */
export function daysBetween(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000);
}

function time(iso: string): number {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? 0 : t;
}

/** The loan's status tag on `today` (decision 14). */
export function loanTag(
  args: { open: boolean; forgivenC: number; dueDate: string | null },
  today: Date,
): LoanTag {
  if (!args.open) return args.forgivenC > 0 ? { kind: 'forgiven' } : { kind: 'paid' };
  if (!args.dueDate) return { kind: 'noDue' };
  const until = daysBetween(localDayKey(today), args.dueDate);
  if (until < 0) return { kind: 'overdue', days: -until };
  if (until === 0) return { kind: 'dueToday' };
  return { kind: 'due', date: args.dueDate, soon: until <= DUE_SOON_DAYS };
}

/** Fold one loan's transactions (any mix; only this loan's confirmed rows are used). */
export function computeLoan(loan: Loan, txns: Transaction[], today: Date): LoanView {
  const rows = txns.filter((t) => t.loan_id === loan.id && t.status === 'confirmed');
  const lend = rows.find((t) => t.loan_role === 'lend') ?? null;
  const repayments = rows
    .filter((t) => t.loan_role === 'repay')
    .sort((a, b) => time(a.occurred_at) - time(b.occurred_at) || time(a.created_at) - time(b.created_at));
  const forgiveness = rows.find((t) => t.loan_role === 'forgive') ?? null;

  const lentC = lend ? toCents(lend.amount) : 0;
  const backC = repayments.reduce((s, t) => s + toCents(t.amount), 0);
  const forgivenC = forgiveness ? toCents(forgiveness.amount) : 0;
  const owedC = Math.max(0, lentC - backC - forgivenC);
  const open = owedC > 0;

  let paidPct = lentC > 0 ? Math.floor((Math.min(backC, lentC) * 100) / lentC) : 0;
  if (open && paidPct >= 100) paidPct = 99;

  let closedDay: string | null = null;
  if (!open) {
    if (forgiveness) closedDay = localDayKey(forgiveness.occurred_at);
    else if (repayments.length > 0) closedDay = localDayKey(repayments[repayments.length - 1].occurred_at);
    else closedDay = localDayKey(lend?.occurred_at ?? loan.created_at);
  }

  return {
    loan,
    lend,
    repayments,
    forgiveness,
    lentC,
    backC,
    forgivenC,
    owedC,
    paidPct,
    open,
    closedDay,
    lentDay: localDayKey(lend?.occurred_at ?? loan.created_at),
    tag: loanTag({ open, forgivenC, dueDate: loan.due_date }, today),
    broken: lend === null,
  };
}

export function computeLoans(loans: Loan[], txns: Transaction[], today: Date): LoanView[] {
  return loans.map((l) => computeLoan(l, txns, today));
}

/**
 * Open loans: those with a due date first — earliest due first, so the most
 * overdue lead — then those without, oldest lend first. Ties: older lend
 * date, then created first (decision 15).
 */
export function compareOpen(a: LoanView, b: LoanView): number {
  const ad = a.loan.due_date;
  const bd = b.loan.due_date;
  if (ad && !bd) return -1;
  if (!ad && bd) return 1;
  if (ad && bd && ad !== bd) return ad < bd ? -1 : 1;
  if (a.lentDay !== b.lentDay) return a.lentDay < b.lentDay ? -1 : 1;
  return time(a.loan.created_at) - time(b.loan.created_at);
}

/** Closed loans: newest close date first; ties newest created first. */
export function compareClosed(a: LoanView, b: LoanView): number {
  const ac = a.closedDay ?? '';
  const bc = b.closedDay ?? '';
  if (ac !== bc) return ac < bc ? 1 : -1;
  return time(b.loan.created_at) - time(a.loan.created_at);
}

export interface LoanGroups {
  open: LoanView[];
  closed: LoanView[];
}

export function groupLoans(views: LoanView[]): LoanGroups {
  return {
    open: views.filter((v) => !v.broken && v.open).sort(compareOpen),
    closed: views.filter((v) => !v.broken && !v.open).sort(compareClosed),
  };
}

export interface LoansSummary {
  /** Sum of what is left on open loans. */
  owed: number;
  /** All-time repayments across every loan, open and closed (decision 17). */
  paidBack: number;
  openCount: number;
  closedCount: number;
  overdueCount: number;
}

export function summarizeLoans(views: LoanView[]): LoansSummary {
  let owedC = 0;
  let backC = 0;
  let openCount = 0;
  let overdueCount = 0;
  let closedCount = 0;
  for (const v of views) {
    if (v.broken) continue;
    backC += v.backC;
    if (!v.open) closedCount += 1;
    if (v.open) {
      owedC += v.owedC;
      openCount += 1;
      if (v.tag.kind === 'overdue') overdueCount += 1;
    }
  }
  return {
    owed: fromCents(owedC),
    paidBack: fromCents(backC),
    openCount,
    closedCount,
    overdueCount,
  };
}

// ---------------------------------------------------------------------------
// Input rules
// ---------------------------------------------------------------------------

export type LoanError =
  | 'nameRequired'
  | 'nameTooLong'
  | 'amountInvalid'
  | 'amountTooManyDecimals'
  | 'amountNotPositive'
  | 'futureDate'
  | 'dueBeforeLend'
  | 'beforeLend'
  | 'overOwed'
  | 'closed'
  | 'linkWrongType'
  | 'linkNotAllowed';

/** Trim, then 1–40 characters (decision 1). */
export function validateName(raw: string): { name: string } | { error: LoanError } {
  const name = raw.trim();
  if (name.length === 0) return { error: 'nameRequired' };
  if (name.length > 40) return { error: 'nameTooLong' };
  return { name };
}

/**
 * An amount typed by the user, in piastres. > 0, at most two decimals
 * (decision 19: more is refused, never rounded).
 */
export function parseAmountCents(raw: string): { cents: number } | { error: LoanError } {
  const s = raw.trim().replace(/,/g, '');
  if (s === '') return { error: 'amountInvalid' };
  if (!/^-?\d*(\.\d*)?$/.test(s) || s === '.' || s === '-') return { error: 'amountInvalid' };
  const [, dec = ''] = s.split('.');
  if (dec.length > 2) return { error: 'amountTooManyDecimals' };
  const n = Number(s);
  if (!Number.isFinite(n)) return { error: 'amountInvalid' };
  const cents = Math.round(n * 100);
  if (cents <= 0) return { error: 'amountNotPositive' };
  return { cents };
}

/** Lend: not in the future; a due date can't be before the lend day (decision 3). */
export function validateLendDates(
  lentAt: Date,
  dueDate: string | null,
  today: Date,
): LoanError | null {
  const lentDay = localDayKey(lentAt);
  if (lentDay > localDayKey(today)) return 'futureDate';
  if (dueDate && dueDate < lentDay) return 'dueBeforeLend';
  return null;
}

/** A due date edited later must still not be before the lend day. */
export function validateDueDate(dueDate: string | null, lentDay: string): LoanError | null {
  if (dueDate && dueDate < lentDay) return 'dueBeforeLend';
  return null;
}

/**
 * Money back: > 0, at most what is still owed, not on a closed loan, not
 * before the lend day and not in the future (decision 5).
 */
export function validateRepayment(
  view: Pick<LoanView, 'owedC' | 'open' | 'lentDay'>,
  amountC: number,
  at: Date,
  today: Date,
): LoanError | null {
  if (!view.open) return 'closed';
  if (amountC <= 0) return 'amountNotPositive';
  if (amountC > view.owedC) return 'overOwed';
  const day = localDayKey(at);
  if (day > localDayKey(today)) return 'futureDate';
  if (day < view.lentDay) return 'beforeLend';
  return null;
}

/** Forgiving is only possible while something is owed; it forgives exactly that. */
export function forgiveAmountCents(view: Pick<LoanView, 'owedC' | 'open'>): number | null {
  return view.open && view.owedC > 0 ? view.owedC : null;
}

/**
 * Payments the "pick an existing payment" lists may offer (decision 6, widened
 * 2026-12-08): the last 60 days of CONFIRMED or PENDING transactions of `type`
 * (linking a pending one confirms it in the same write), never a paired transfer,
 * never one already linked to a loan, never a "Don't count in totals" or a
 * system (loan) category. Newest first.
 */
export function linkCandidates(
  txns: Transaction[],
  type: 'expense' | 'income',
  today: Date,
  notCounted: ReadonlySet<string>,
  system: ReadonlySet<string>,
): Transaction[] {
  const fromDay = (() => {
    const d = new Date(today);
    d.setDate(d.getDate() - LINK_WINDOW_DAYS);
    return localDayKey(d);
  })();
  const todayDay = localDayKey(today);
  return txns
    .filter((t) => {
      if (t.type !== type) return false;
      if (t.status !== 'confirmed' && t.status !== 'pending') return false;
      if (t.is_internal_transfer) return false;
      if (t.loan_id != null) return false;
      if (notCounted.has(t.category_slug) || system.has(t.category_slug)) return false;
      const day = localDayKey(t.occurred_at);
      return day >= fromDay && day <= todayDay;
    })
    .sort((a, b) => time(b.occurred_at) - time(a.occurred_at));
}

/** Is `t` a payment a link may use right now (same rules as the list)? */
export function canLink(
  t: Transaction,
  type: 'expense' | 'income',
  today: Date,
  notCounted: ReadonlySet<string>,
  system: ReadonlySet<string>,
): boolean {
  return linkCandidates([t], type, today, notCounted, system).length === 1;
}

/** The category a linked payment goes back to when it leaves its loan. */
export function revertCategory(
  t: Pick<Transaction, 'type' | 'loan_original_category'>,
  exists: (slug: string) => boolean,
): string {
  const original = t.loan_original_category;
  if (original && exists(original)) return original;
  return t.type === 'income' ? 'other_income' : 'other_expense';
}
