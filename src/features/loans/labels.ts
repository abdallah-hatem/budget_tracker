/** Lent money — display strings (English only). Pure. */
import { t } from '../../lib/i18n';
import { fill, monthName } from '../categoryView/labels';
import type { Locale, Transaction } from '../../types';
import type { LoanError, LoanTag } from './math';

/** "7 Dec" for a "YYYY-MM-DD" day; the year is added when it isn't this year's. */
export function shortDay(day: string, today: Date): string {
  const [y, m, d] = day.split('-').map(Number);
  const base = `${d} ${monthName(m - 1, 'en', true)}`;
  return y === today.getFullYear() ? base : `${base} ${y}`;
}

export function tagLabel(tag: LoanTag, locale: Locale, today: Date): string {
  switch (tag.kind) {
    case 'overdue':
      return tag.days === 1 ? t('loans.tag.overdue1', locale) : fill(t('loans.tag.overdueN', locale), { n: tag.days });
    case 'dueToday':
      return t('loans.tag.dueToday', locale);
    case 'due':
      return fill(t('loans.tag.due', locale), { date: shortDay(tag.date, today) });
    case 'noDue':
      return t('loans.tag.noDue', locale);
    case 'paid':
      return t('loans.tag.paid', locale);
    case 'forgiven':
      return t('loans.tag.forgiven', locale);
  }
}

/** The tag's colour role: overdue → danger, due soon / today → warning, else neutral. */
export type TagTone = 'danger' | 'warning' | 'neutral' | 'accent';

export function tagTone(tag: LoanTag): TagTone {
  if (tag.kind === 'overdue') return 'danger';
  if (tag.kind === 'dueToday' || (tag.kind === 'due' && tag.soon)) return 'warning';
  if (tag.kind === 'paid') return 'accent';
  return 'neutral';
}

/** "Lent 7 Dec · from Main" — always the account (decision 2, 20). */
export function metaLine(
  lentDay: string,
  accountName: string | null,
  locale: Locale,
  today: Date,
): string {
  return fill(t('loans.meta', locale), {
    date: shortDay(lentDay, today),
    account: accountName ?? t('loans.deletedAccount', locale),
  });
}

/** How a loan row reads in the Transactions list. */
export function loanTxnLabel(
  txn: Pick<Transaction, 'loan_role'>,
  name: string | undefined,
  locale: Locale,
): string {
  if (!name) return t('loans.loanGeneric', locale);
  switch (txn.loan_role) {
    case 'lend':
      return fill(t('loans.loanTo', locale), { name });
    case 'repay':
    case 'forgive_offset':
      return fill(t('loans.paidBackBy', locale), { name });
    case 'forgive':
      return fill(t('loans.forgivenFor', locale), { name });
    default:
      return t('loans.loanGeneric', locale);
  }
}

export function errorText(code: LoanError | 'server', locale: Locale): string {
  return t(`loans.error.${code}`, locale);
}

