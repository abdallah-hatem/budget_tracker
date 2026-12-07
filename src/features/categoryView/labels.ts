import type { Locale } from '../../types';
import { formatMoneyCompact } from '../../lib/money';

const MONTHS_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const MONTHS_EN_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_AR = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
];

/** Weekday headers, Saturday first (see WEEK_START_DAY in compute.ts). */
const WEEK_EN = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const WEEK_AR = ['س', 'ح', 'ن', 'ث', 'ر', 'خ', 'ج'];

export function monthName(month: number, locale: Locale, short = false): string {
  if (locale === 'ar') return MONTHS_AR[month] ?? '';
  return (short ? MONTHS_EN_SHORT : MONTHS_EN)[month] ?? '';
}

export function weekdayHeaders(locale: Locale): string[] {
  return locale === 'ar' ? WEEK_AR : WEEK_EN;
}

/** Fill `{name}` placeholders in a translated string. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? String(values[k]) : m));
}

/**
 * A whole-number amount for use INSIDE a sentence ("16% more than October
 * (5,920)") — no currency symbol, Western digits; masked when amounts are hidden.
 */
export function inlineAmount(amount: number, hidden: boolean): string {
  if (hidden) return '•••';
  return formatMoneyCompact(amount, { sign: 'none' }).replace('E£ ', '');
}
