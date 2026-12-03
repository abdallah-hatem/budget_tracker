/**
 * "Include not-counted" dashboard switch.
 *
 * OFF (default): the dashboard follows the "Don't count in totals" rules —
 * flagged outflows are not spending, only recognised gain counts as income.
 * ON: raw totals — every flagged transaction counted at face value, exactly as
 * before the feature existed. Shared by the dashboard and Statistics; budgets,
 * the widget and the server budget alerts always use the OFF rules.
 *
 * A per-device display preference, persisted in AsyncStorage with a
 * module-level cache + listener set — mirrors src/features/budgets/showOnHome.ts.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

const KEY = 'dashboard_include_not_counted_v1';

/** Off until the user opts in. */
const DEFAULT = false;

let cache: boolean | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const fn of listeners) fn();
}

export async function getIncludeNotCounted(): Promise<boolean> {
  if (cache !== null) return cache;
  let stored = DEFAULT;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    stored = raw === null ? DEFAULT : raw === 'true';
  } catch {
    stored = DEFAULT;
  }
  // A tap that landed while this read was in flight wins over the stale read.
  if (cache === null) cache = stored;
  return cache;
}

export async function setIncludeNotCounted(next: boolean): Promise<void> {
  cache = next;
  try {
    await AsyncStorage.setItem(KEY, String(next));
  } catch {
    /* best-effort — the in-memory value still applies for this session */
  }
  emit();
}

/** Test seam: drop the cached value so the next read hits storage. */
export function resetIncludeNotCountedCache(): void {
  cache = null;
}

/** Subscribe to the preference (defaults to OFF until the stored value loads). */
export function useIncludeNotCounted(): boolean {
  const [value, setValue] = useState<boolean>(cache ?? DEFAULT);

  useEffect(() => {
    let alive = true;
    const read = () => {
      void getIncludeNotCounted().then((v) => {
        if (alive) setValue(v);
      });
    };
    read();
    listeners.add(read);
    return () => {
      alive = false;
      listeners.delete(read);
    };
  }, []);

  return value;
}
