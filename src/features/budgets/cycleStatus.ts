import type { Locale } from '@/src/types';
import type { BudgetCycle } from './types';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/**
 * Compact copy for the time remaining in a budget cycle. The budget rail is
 * already occupied by spend progress, so this label carries the exact unit
 * while the marker communicates where "now" sits in that same cycle.
 */
export function cycleRemainingLabel(
  cycle: BudgetCycle,
  locale: Locale,
  now = new Date(),
): string {
  const endMs = new Date(cycle.end).getTime();
  const remainingMs = endMs - now.getTime();
  if (!Number.isFinite(endMs) || remainingMs <= 0) {
    return locale === 'ar' ? 'ينتهي اليوم' : 'Ends today';
  }

  if (remainingMs < DAY_MS) {
    const hours = Math.max(1, Math.ceil(remainingMs / HOUR_MS));
    return locale === 'ar' ? `متبقي ${hours} ساعة` : `${hours}h left`;
  }

  const days = Math.max(1, Math.ceil(remainingMs / DAY_MS));
  return locale === 'ar' ? `متبقي ${days} أيام` : `${days}d left`;
}

export function cycleMarkerFraction(cycle: BudgetCycle): number {
  if (!Number.isFinite(cycle.elapsedFraction)) return 0;
  return Math.min(1, Math.max(0, cycle.elapsedFraction));
}
