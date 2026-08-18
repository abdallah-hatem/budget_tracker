/**
 * Lightweight cross-tab navigation intent.
 *
 * The Dashboard sets a category + view type before navigating to the
 * Transactions tab. Transactions reads (and clears) the intent on mount
 * so the filter is pre-selected for the user.
 *
 * This avoids URL-search-param quirks with expo-router tab navigators
 * and keeps the coupling minimal.
 */

import type { TxnType } from '../../types';

interface NavIntent {
  categorySlug: string;
  type: TxnType;
}

let pending: NavIntent | null = null;

/** Set the intent (called by the Dashboard before navigation). */
export function setCategoryNavIntent(categorySlug: string, type: TxnType) {
  pending = { categorySlug, type };
}

/** Consume the intent (called by Transactions on mount). Returns null if nothing is pending. */
export function consumeCategoryNavIntent(): NavIntent | null {
  const intent = pending;
  pending = null;
  return intent;
}
