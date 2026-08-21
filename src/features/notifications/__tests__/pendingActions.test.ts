import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  enqueueAction,
  drainActions,
  getPendingActions,
  resetPendingActionsCache,
  type PendingAction,
} from '../pendingActions';

const entry = (over: Partial<PendingAction> = {}): PendingAction => ({
  txnId: 't1',
  action: 'confirm',
  at: Date.now(),
  ...over,
});

describe('notification pendingActions queue', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    resetPendingActionsCache();
  });

  it('round-trips an enqueued entry through storage', async () => {
    await enqueueAction(entry({ txnId: 't1', action: 'confirm' }));
    resetPendingActionsCache(); // force a re-read from storage
    const list = await getPendingActions();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ txnId: 't1', action: 'confirm' });
  });

  it('de-duplicates on (txnId, action) — a repeated tap does not queue twice', async () => {
    await enqueueAction(entry({ txnId: 't1', action: 'confirm', at: 1 }));
    await enqueueAction(entry({ txnId: 't1', action: 'confirm', at: 2 }));
    const list = await getPendingActions();
    expect(list).toHaveLength(1);
    // The later enqueue replaces the earlier one (fresher timestamp wins).
    expect(list[0].at).toBe(2);
  });

  it('does not de-duplicate different actions on the same txn', async () => {
    await enqueueAction(entry({ txnId: 't1', action: 'confirm' }));
    await enqueueAction(entry({ txnId: 't1', action: 'reject' }));
    const list = await getPendingActions();
    expect(list).toHaveLength(2);
  });

  it('drainActions removes entries whose apply RESOLVES', async () => {
    await enqueueAction(entry({ txnId: 't1', action: 'confirm' }));
    const apply = jest.fn(async () => {});
    await drainActions(apply);
    expect(apply).toHaveBeenCalledTimes(1);
    expect(await getPendingActions()).toHaveLength(0);
  });

  it('drainActions KEEPS entries whose apply REJECTS, and a later drain retries them', async () => {
    await enqueueAction(entry({ txnId: 't1', action: 'confirm' }));

    // First drain: simulate the write failing (offline / app suspended).
    const failing = jest.fn(async () => {
      throw new Error('network unavailable');
    });
    await drainActions(failing);
    expect(failing).toHaveBeenCalledTimes(1);
    // The entry survives — this is the core regression check: the action is
    // no longer lost just because the first attempt failed.
    expect(await getPendingActions()).toHaveLength(1);

    // Second drain (e.g. next foreground): this time it succeeds.
    const succeeding = jest.fn(async () => {});
    await drainActions(succeeding);
    expect(succeeding).toHaveBeenCalledTimes(1);
    expect(await getPendingActions()).toHaveLength(0);
  });

  it('drainActions never throws even when apply always rejects', async () => {
    await enqueueAction(entry({ txnId: 't1', action: 'confirm' }));
    const alwaysFails = async () => {
      throw new Error('boom');
    };
    await expect(drainActions(alwaysFails)).resolves.toBeUndefined();
    expect(await getPendingActions()).toHaveLength(1);
  });

  it('caps the queue at 50 entries, dropping the oldest first', async () => {
    for (let i = 0; i < 55; i += 1) {
      await enqueueAction(entry({ txnId: `t${i}`, action: 'confirm', at: i }));
    }
    const list = await getPendingActions();
    expect(list).toHaveLength(50);
    // The oldest 5 (t0..t4) were dropped; t5 is now the oldest surviving entry.
    expect(list[0].txnId).toBe('t5');
    expect(list[list.length - 1].txnId).toBe('t54');
  });
});
