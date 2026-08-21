/**
 * Durable queue for notification quick-action writes (Confirm / Reject /
 * quick preset / note).
 *
 * A notification action button runs in a very short iOS background window
 * (`opensAppToForeground: false`). Previously the DB write happened directly
 * inside `handleResponse`'s best-effort try/catch — if the write failed
 * (device offline, or iOS suspended the app mid-request), the
 * action was silently lost forever: the badge had already decremented, but
 * the transaction row stayed Pending.
 *
 * This queue makes the action durable: `enqueueAction` persists the intent to
 * AsyncStorage (survives app suspension/kill) BEFORE the write is attempted,
 * then `drainActions` performs each queued entry — an entry is only removed
 * once its write actually succeeds. A failed entry stays queued for the next
 * drain (next foreground / cold start) to retry.
 *
 * Provider-free, module-level cache + AsyncStorage, mirrors
 * src/features/budgets/showOnHome.ts — must work outside any provider since
 * useNotifications runs above all providers in RootNavigator.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { TxnType } from '@/src/types';

export interface PendingAction {
  txnId: string;
  /**
   * 'confirm' | 'reject' | 'note' | `quick:<presetId>`.
   * For a quick-action entry this is only an identifier (kept stable per
   * preset so repeated taps of the SAME preset de-duplicate) — the fields
   * actually applied are `categorySlug` / `type` / `note` below, resolved at
   * enqueue time, so the queued action still applies correctly even if the
   * user edits or deletes that preset before the drain succeeds.
   */
  action: string;
  note?: string;
  categorySlug?: string;
  type?: TxnType;
  at: number;
}

const KEY = 'notif_pending_actions_v1';

/** Cap so a permanently-failing entry can't grow the queue unbounded. The
 *  OLDEST entry is dropped first when the cap is exceeded. */
const MAX_ENTRIES = 50;

let cache: PendingAction[] | null = null;

function isValid(v: unknown): v is PendingAction {
  const e = v as PendingAction;
  return (
    !!e &&
    typeof e.txnId === 'string' &&
    typeof e.action === 'string' &&
    typeof e.at === 'number'
  );
}

async function readCache(): Promise<PendingAction[]> {
  if (cache) return cache;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown[]) : [];
    cache = Array.isArray(parsed) ? parsed.filter(isValid) : [];
  } catch {
    cache = [];
  }
  return cache;
}

async function persist(list: PendingAction[]): Promise<void> {
  cache = list;
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* best-effort — the in-memory queue still applies for this session */
  }
}

/**
 * Append an entry, de-duplicated on `(txnId, action)` so repeated taps (or a
 * replayed cold-start notification response) never queue the same write
 * twice. Caps the queue at MAX_ENTRIES, dropping the OLDEST entry first.
 */
export async function enqueueAction(entry: PendingAction): Promise<void> {
  const list = await readCache();
  const withoutDupe = list.filter(
    (e) => !(e.txnId === entry.txnId && e.action === entry.action),
  );
  const next = [...withoutDupe, entry];
  while (next.length > MAX_ENTRIES) next.shift();
  await persist(next);
}

export async function getPendingActions(): Promise<PendingAction[]> {
  return [...(await readCache())];
}

/** Test seam: drop the cached value so the next read hits storage. */
export function resetPendingActionsCache(): void {
  cache = null;
}

/**
 * Attempt every queued entry via `apply`. An entry is removed only when
 * `apply` RESOLVES for it; an entry whose `apply` REJECTS is kept for the
 * next drain (e.g. offline, or the app got suspended mid-write). Never
 * throws itself, so it is always safe to call fire-and-forget.
 */
export async function drainActions(
  apply: (entry: PendingAction) => Promise<void>,
): Promise<void> {
  let list: PendingAction[];
  try {
    list = await readCache();
  } catch {
    return;
  }
  if (list.length === 0) return;

  const remaining: PendingAction[] = [];
  for (const entry of list) {
    try {
      await apply(entry);
    } catch {
      remaining.push(entry);
    }
  }
  if (remaining.length !== list.length) {
    // persist() never throws (AsyncStorage errors are caught internally).
    await persist(remaining);
  }
}
