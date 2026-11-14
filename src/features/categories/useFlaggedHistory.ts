import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { excludedFromTotalsSlugs } from '../../lib/categories';
import { listTransactions } from '../transactions/api';
import { useCategoriesVersion } from './useCategoriesVersion';
import type { Transaction } from '../../types';

/**
 * The FULL confirmed history (all time, no date bound) of every category
 * flagged "Don't count in totals". Gain recognition (gains.ts) needs it: a
 * month's gain depends on everything paid in and taken out before that month,
 * which a screen's own date-bounded fetch does not contain.
 *
 * No request is made while no category is flagged. Re-fetches when the set of
 * flagged categories changes; call `refresh` alongside the screen's own.
 */
export function useFlaggedHistory(): { data: Transaction[]; refresh: () => Promise<void> } {
  const version = useCategoriesVersion();
  // Stable, sorted key so a registry change that doesn't touch flags is a no-op.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const key = useMemo(() => [...excludedFromTotalsSlugs()].sort().join(','), [version]);
  const [data, setData] = useState<Transaction[]>([]);
  const keyRef = useRef(key);
  keyRef.current = key;
  const reqId = useRef(0);

  const refresh = useCallback(async () => {
    const my = ++reqId.current;
    const slugs = keyRef.current ? keyRef.current.split(',') : [];
    if (slugs.length === 0) {
      setData((d) => (d.length === 0 ? d : []));
      return;
    }
    try {
      const rows = await listTransactions({ category_slugs: slugs, status: 'confirmed' });
      if (my === reqId.current) setData(rows);
    } catch {
      // Best-effort: without history no gain is shown; totals stay correct.
      if (my === reqId.current) setData([]);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [key, refresh]);

  return { data, refresh };
}
