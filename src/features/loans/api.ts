/**
 * Lent money — reads and writes. Every write is checked twice: here (fresh
 * state, friendly message) and by the database guard trigger (0027, redefined in 0028), which
 * refuses over-repayment, a second forgive, a row left pending and re-linking even
 * when two requests race (a double-tapped Save).
 */
import { supabase } from '../../lib/supabase';
import {
  LOAN_IN_SLUG,
  LOAN_OUT_SLUG,
  categoryBySlug,
  excludedFromTotalsSlugs,
  SYSTEM_CATEGORIES,
} from '../../lib/categories';
import type { Loan, LoanRole, Transaction } from '../../types';
import {
  LINK_WINDOW_DAYS,
  canLink,
  computeLoan,
  forgiveAmountCents,
  fromCents,
  revertCategory,
  validateDueDate,
  validateLendDates,
  validateName,
  validateRepayment,
  toCents,
  type LoanError,
} from './math';

/** > 0 and whole piastres (at most two decimals, never rounded — decision 19). */
function checkAmount(amount: number): void {
  if (!Number.isFinite(amount) || amount <= 0) throw new LoanRuleError('amountNotPositive');
  if (Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-6) {
    throw new LoanRuleError('amountTooManyDecimals');
  }
}

/** Trimmed 1–40 name, or a refusal. */
function cleanDetails(d: LoanDetails): LoanDetails {
  const n = validateName(d.name);
  if ('error' in n) throw new LoanRuleError(n.error);
  const note = d.note?.trim() ? d.note.trim() : null;
  return { name: n.name, dueDate: d.dueDate, note };
}

/** A refused write, carrying the rule that refused it. */
export class LoanRuleError extends Error {
  constructor(public readonly code: LoanError | 'server') {
    super(code);
    this.name = 'LoanRuleError';
  }
}

const SERVER_CODES: Record<string, LoanError> = {
  loan_overpaid: 'overOwed',
  loan_already_forgiven: 'closed',
  loan_already_linked: 'linkNotAllowed',
  loan_pending: 'linkNotAllowed',
  loan_internal_transfer: 'linkNotAllowed',
  loan_wrong_type: 'linkWrongType',
  loan_second_lend: 'linkNotAllowed',
  loan_link_not_allowed: 'linkNotAllowed',
  loan_row_locked: 'linkNotAllowed',
  loan_bad_offset: 'linkNotAllowed',
  loan_forgiven: 'closed',
  loan_future_date: 'futureDate',
  loan_before_lend: 'beforeLend',
};

/** Map a database error to the rule it broke (falls back to a plain Error). */
export function toLoanError(message: string): Error {
  for (const [needle, code] of Object.entries(SERVER_CODES)) {
    if (message.includes(needle)) return new LoanRuleError(code);
  }
  return new Error(message);
}

const SYSTEM_SLUGS: ReadonlySet<string> = new Set(SYSTEM_CATEGORIES.map((c) => c.slug));

/**
 * Statuses a pick list may offer (2026-12-08): confirmed payments, and pending
 * items — linking a pending one confirms it in the same write.
 */
const LINKABLE_STATUSES = ['confirmed', 'pending'];

/** What Confirm does to a row (§6, §12 rule 13): confirmed, message text gone. */
const CONFIRM_PATCH = { status: 'confirmed' as const, raw_text: null };

export async function listLoans(): Promise<Loan[]> {
  const { data, error } = await supabase
    .from('loans')
    .select('*')
    .order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as Loan[];
}

/** Every confirmed transaction linked to a loan (all loans, all time). */
export async function listLoanTransactions(loanId?: string): Promise<Transaction[]> {
  const out: Transaction[] = [];
  const PAGE = 1000;
  for (let offset = 0; ; offset += PAGE) {
    let q = supabase.from('transactions').select('*').eq('status', 'confirmed');
    q = loanId ? q.eq('loan_id', loanId) : q.not('loan_id', 'is', null);
    const { data, error } = await q
      .order('occurred_at', { ascending: true })
      .order('id', { ascending: true })
      .range(offset, offset + PAGE - 1);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as Transaction[];
    out.push(...rows);
    if (rows.length < PAGE) return out;
  }
}

async function loadLoan(loanId: string): Promise<Loan> {
  const { data, error } = await supabase.from('loans').select('*').eq('id', loanId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new LoanRuleError('closed');
  return data as Loan;
}

/** The loan as it is right now in the database (for the pre-write checks). */
export async function freshLoanView(loanId: string, today: Date = new Date()) {
  const [loan, txns] = await Promise.all([loadLoan(loanId), listLoanTransactions(loanId)]);
  return computeLoan(loan, txns, today);
}

export interface LoanDetails {
  name: string;
  dueDate: string | null;
  note: string | null;
}

/**
 * The loan and its money out in one database transaction (create_loan, 0027;
 * 0028 lets it link a pending expense, confirming it in the same update):
 * a new expense, or the existing payment `txnId` linked to it. A failure
 * leaves nothing behind.
 */
async function createLoan(
  d: LoanDetails,
  money: { amount: number; occurredAt: string; accountId: string | null } | { txnId: string },
): Promise<Loan> {
  const args =
    'txnId' in money
      ? { p_name: d.name, p_due_date: d.dueDate, p_note: d.note, p_txn_id: money.txnId }
      : {
          p_name: d.name,
          p_due_date: d.dueDate,
          p_note: d.note,
          p_amount: money.amount,
          p_occurred_at: money.occurredAt,
          p_account_id: money.accountId,
        };
  const { data, error } = await supabase.rpc('create_loan', args);
  if (error) throw toLoanError(error.message);
  const loan = (Array.isArray(data) ? data[0] : data) as Loan | null;
  if (!loan) throw new Error('create_loan returned no loan');
  return loan;
}

/** New money out: a confirmed expense from `accountId`, linked to a new loan. */
export async function lendMoney(
  d: LoanDetails & { amount: number; occurredAt: string; accountId: string | null; today?: Date },
): Promise<Loan> {
  const details = cleanDetails(d);
  checkAmount(d.amount);
  const rule = validateLendDates(new Date(d.occurredAt), d.dueDate, d.today ?? new Date());
  if (rule) throw new LoanRuleError(rule);
  return createLoan(details, { amount: d.amount, occurredAt: d.occurredAt, accountId: d.accountId });
}

/**
 * Turn an existing payment into loan money: nothing new is created, so the
 * money never leaves (or arrives in) the account twice. A pending item is
 * confirmed in the same update (it leaves the Pending list and the badge). Its category is kept
 * in `loan_original_category` so unlinking puts it back. Only a payment the
 * pick list may offer can be linked.
 */
async function linkPayment(
  txn: Transaction,
  loanId: string,
  role: LoanRole,
  today: Date = new Date(),
): Promise<void> {
  const type = role === 'lend' ? 'expense' : 'income';
  if (txn.type !== type) throw new LoanRuleError('linkWrongType');
  if (!canLink(txn, type, today, excludedFromTotalsSlugs(), SYSTEM_SLUGS)) {
    throw new LoanRuleError('linkNotAllowed');
  }
  const { data, error } = await supabase
    .from('transactions')
    .update({
      loan_id: loanId,
      loan_role: role,
      loan_linked: true,
      loan_original_category: txn.category_slug,
      category_slug: role === 'lend' ? LOAN_OUT_SLUG : LOAN_IN_SLUG,
      // A pending item is confirmed by the same write, exactly as Confirm on
      // the Pending screen does (§6): status → confirmed, and the original
      // message text is cleared (§12 rule 13; the 0013 trigger and the 0028
      // loan guard clear it server-side too).
      ...CONFIRM_PATCH,
    })
    .eq('id', txn.id)
    .is('loan_id', null)
    .in('status', LINKABLE_STATUSES)
    // Only while the row is still what the user picked: loan_original_category
    // comes from this copy, so a row edited (re-categorised, confirmed) since
    // the list loaded must not be linked with stale values — 0 rows → refused.
    .eq('category_slug', txn.category_slug)
    .eq('status', txn.status)
    .select('id');
  if (error) throw toLoanError(error.message);
  if (!data || data.length === 0) throw new LoanRuleError('linkNotAllowed');
}

/** Lend by picking a payment already in the app. */
export async function lendFromPayment(
  d: LoanDetails & { txn: Transaction; today?: Date },
): Promise<Loan> {
  const details = cleanDetails(d);
  const rule = validateLendDates(new Date(d.txn.occurred_at), d.dueDate, d.today ?? new Date());
  if (rule) throw new LoanRuleError(rule);
  if (d.txn.type !== 'expense') throw new LoanRuleError('linkWrongType');
  if (!canLink(d.txn, 'expense', d.today ?? new Date(), excludedFromTotalsSlugs(), SYSTEM_SLUGS)) {
    throw new LoanRuleError('linkNotAllowed');
  }
  return createLoan(details, { txnId: d.txn.id });
}

/** Money back: a confirmed income into `accountId`, at most what is owed. */
export async function recordRepayment(args: {
  loanId: string;
  amount: number;
  occurredAt: string;
  accountId: string | null;
  today?: Date;
}): Promise<void> {
  const today = args.today ?? new Date();
  checkAmount(args.amount);
  const view = await freshLoanView(args.loanId, today);
  const rule = validateRepayment(view, toCents(args.amount), new Date(args.occurredAt), today);
  if (rule) throw new LoanRuleError(rule);
  const { error } = await supabase.from('transactions').insert({
    type: 'income',
    amount: args.amount,
    currency: 'EGP',
    category_slug: LOAN_IN_SLUG,
    note: null,
    raw_text: null,
    source: 'text',
    status: 'confirmed',
    confidence: null,
    occurred_at: args.occurredAt,
    ...(args.accountId ? { account_id: args.accountId } : {}),
    loan_id: args.loanId,
    loan_role: 'repay',
  });
  if (error) throw toLoanError(error.message);
}

/** Money back by picking an income already in the app. */
export async function repayFromPayment(args: {
  loanId: string;
  txn: Transaction;
  today?: Date;
}): Promise<void> {
  const today = args.today ?? new Date();
  const view = await freshLoanView(args.loanId, today);
  const rule = validateRepayment(view, toCents(args.txn.amount), new Date(args.txn.occurred_at), today);
  if (rule) throw new LoanRuleError(rule);
  await linkPayment(args.txn, args.loanId, 'repay', today);
}

/**
 * Forgive the rest. Two rows, one statement (atomic), same account, same day,
 * same amount:
 *   - an expense in the category the user picked — this IS spending, dated the
 *     forgive day (§8, §9);
 *   - an income in the loan category, role forgive_offset — never counts and
 *     is hidden from lists; it only cancels the expense in the account balance.
 */
export async function forgiveLoan(args: {
  loanId: string;
  categorySlug: string;
  occurredAt?: string;
  today?: Date;
}): Promise<number> {
  const today = args.today ?? new Date();
  // Forgiven money is real spending: only an ordinary expense category
  // (never a "Don't count in totals" or a loan category — decision 10).
  const cat = categoryBySlug(args.categorySlug);
  if (!cat || cat.kind !== 'expense' || cat.exclude_from_totals === true || SYSTEM_SLUGS.has(cat.slug)) {
    throw new LoanRuleError('linkWrongType');
  }
  const view = await freshLoanView(args.loanId, today);
  const owedC = forgiveAmountCents(view);
  if (owedC === null) throw new LoanRuleError('closed');
  const amount = fromCents(owedC);
  const occurredAt = args.occurredAt ?? today.toISOString();
  const accountId = view.lend?.account_id ?? null;
  const base = {
    amount,
    currency: 'EGP',
    note: null,
    raw_text: null,
    source: 'text' as const,
    status: 'confirmed' as const,
    confidence: null,
    occurred_at: occurredAt,
    ...(accountId ? { account_id: accountId } : {}),
    loan_id: args.loanId,
  };
  const { error } = await supabase.from('transactions').insert([
    { ...base, type: 'expense', category_slug: args.categorySlug, loan_role: 'forgive' },
    { ...base, type: 'income', category_slug: LOAN_IN_SLUG, loan_role: 'forgive_offset' },
  ]);
  if (error) throw toLoanError(error.message);
  return amount;
}

/** Edit name, due date (null clears it) and note. Money is never edited here. */
export async function updateLoan(id: string, d: LoanDetails): Promise<void> {
  const details = cleanDetails(d);
  const view = await freshLoanView(id);
  const rule = validateDueDate(details.dueDate, view.lentDay);
  if (rule) throw new LoanRuleError(rule);
  const { error } = await supabase
    .from('loans')
    .update({ name: details.name, due_date: details.dueDate, note: details.note })
    .eq('id', id);
  if (error) throw new Error(error.message);
}

/**
 * Delete the loan (atomic, server side): linked payments go back to their
 * original category; created money out/back and the forgiveness rows are
 * deleted. A loan that is already gone is a no-op.
 */
export async function deleteLoan(id: string): Promise<void> {
  const { error } = await supabase.rpc('delete_loan', { p_loan_id: id });
  if (error) throw new Error(error.message);
}

/**
 * Remove one repayment from its loan (asks first, in the UI): a linked income
 * goes back to being an ordinary transaction in its original category; one
 * created here is deleted.
 */
export async function removeRepayment(txn: Transaction): Promise<void> {
  if (txn.loan_role !== 'repay' || !txn.loan_id) throw new LoanRuleError('linkNotAllowed');
  // A forgiven loan's repayments are fixed: removing one would reopen the
  // loan with an amount owed that can't be forgiven again (the database
  // refuses it too — loan_forgiven).
  const view = await freshLoanView(txn.loan_id);
  if (view.forgiveness) throw new LoanRuleError('closed');
  if (txn.loan_linked) {
    const { error } = await supabase
      .from('transactions')
      .update({
        category_slug: revertCategory(txn, (s) => categoryBySlug(s) !== undefined),
        loan_id: null,
        loan_role: null,
        loan_linked: false,
        loan_original_category: null,
      })
      .eq('id', txn.id);
    if (error) throw toLoanError(error.message);
    return;
  }
  const { error } = await supabase.from('transactions').delete().eq('id', txn.id);
  if (error) throw toLoanError(error.message);
}

/** Raw rows for the pick lists (filtered by linkCandidates in the UI). */
export async function listRecentForLinking(
  type: 'expense' | 'income',
  today: Date = new Date(),
): Promise<Transaction[]> {
  const from = new Date(today);
  from.setDate(from.getDate() - LINK_WINDOW_DAYS - 1);
  const { data, error } = await supabase
    .from('transactions')
    .select('*')
    .eq('type', type)
    .in('status', LINKABLE_STATUSES)
    .is('loan_id', null)
    .gte('occurred_at', from.toISOString())
    .order('occurred_at', { ascending: false })
    .limit(200);
  if (error) throw new Error(error.message);
  return (data ?? []) as Transaction[];
}
