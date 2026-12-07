/**
 * useNotifications — side-effect hook mounted in RootNavigator.
 *
 * Responsibilities:
 *  1. Register the device's Expo push token with Supabase when the user is
 *     signed in (runs once per user id).
 *  2. Deep-link to `/(tabs)/pending` when a notification is tapped while the
 *     app is open (foreground response listener).
 *  3. Handle cold-start taps: if the app was launched via a notification tap,
 *     navigate to the embedded `data.url` on first mount.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import * as Notifications from 'expo-notifications';
import { useRouter, useRootNavigationState } from 'expo-router';
import { useSession } from '@/src/features/auth/SessionProvider';
import { registerForPushNotificationsAsync } from './notifications';
import { ensureIngestToken } from '@/src/features/ingest/api';
import {
  updateTransaction,
  deletePendingTransaction,
  updatePendingTransaction,
} from '@/src/features/transactions/api';
import { useDataSync } from '@/src/features/sync/dataSync';
import { categoryLabel } from '@/src/features/transactions/display';
import { subscribeCategories, getCategoriesVersion } from '@/src/lib/categories';
import {
  getQuickActions,
  subscribeQuickActions,
  peekQuickActions,
  type QuickAction,
} from './quickActions';
import { enqueueAction, drainActions, type PendingAction } from './pendingActions';
import { t } from '@/src/lib/i18n';
import type { Locale } from '@/src/types';

/** Notification action identifier prefix for a user-defined quick action. */
const QUICK_PREFIX = 'quick:';

/** Category id set on the SMS-pending push (see ingest-sms). Long-pressing such
 *  a notification surfaces Confirm / Edit / Reject action buttons. */
export const SMS_PENDING_CATEGORY = 'sms_pending';

export function useNotifications(): void {
  const router = useRouter();
  const { profile } = useSession();
  const locale: Locale = profile?.locale ?? 'en';
  const { notifyTxnsChanged } = useDataSync();

  // User-defined notification quick actions. Kept in state (drives the category
  // registration) AND in a ref (so the response handler reads the latest without
  // re-subscribing). Loaded once + refreshed on every change from Settings.
  const [quickActions, setQuickActionsState] = useState<QuickAction[]>([]);
  const quickActionsRef = useRef<QuickAction[]>(peekQuickActions());
  useEffect(() => {
    let alive = true;
    const load = () => {
      void getQuickActions().then((list) => {
        if (!alive) return;
        quickActionsRef.current = list;
        setQuickActionsState(list);
      });
    };
    load();
    const unsub = subscribeQuickActions(load);
    return () => {
      alive = false;
      unsub();
    };
  }, []);

  // The custom-category registry (src/lib/categories) hydrates asynchronously
  // after sign-in (CategoriesProvider). Track its version so the notification
  // category registration effect below re-runs once it changes — otherwise a
  // custom category's slug (e.g. "c_23232") can get baked into the registered
  // action buttons if that effect ran before hydration finished, and it would
  // never re-register since neither `locale` nor `quickActions` change later.
  const [categoriesVersion, setCategoriesVersion] = useState(getCategoriesVersion());
  useEffect(() => subscribeCategories(() => setCategoriesVersion(getCategoriesVersion())), []);

  // Drop the app-icon badge by one, LOCALLY (no network). A notification action
  // runs in a very short iOS background window; a network round-trip (fetching
  // the true count) often doesn't finish before the app is suspended, so the
  // badge never updates. Decrementing is instant, so it commits in time. Any
  // drift is reconciled by usePendingBadge from the true count on next open.
  const decrementBadge = useCallback(async () => {
    try {
      const current = await Notifications.getBadgeCountAsync();
      await Notifications.setBadgeCountAsync(Math.max(0, current - 1));
    } catch {
      /* best-effort */
    }
  }, []);

  // Apply ONE queued entry (confirm / reject / note / quick preset) against
  // the API. Called by drainPendingActions below — an entry that throws here
  // stays queued for the next drain (see pendingActions.ts). Deleting an
  // already-deleted row and confirming an already-confirmed row are both
  // idempotent, so replaying an entry that in fact already landed (e.g. the
  // write succeeded but the response never reached JS to record it) is
  // harmless.
  //
  // Reject and quick actions apply ONLY to a row that is still pending: a late
  // action (queued while offline, drained after the user confirmed, edited or
  // linked the row to a loan in the app) must never delete or re-file it. When
  // nothing matched it resolves false and the entry is dropped from the queue
  // (only a thrown error keeps it for a retry).
  // Resolves true when something was actually applied.
  const applyPendingAction = useCallback(async (entry: PendingAction): Promise<boolean> => {
    if (entry.action === 'confirm') {
      await updateTransaction(entry.txnId, { status: 'confirmed' });
      return true;
    }
    if (entry.action === 'reject') {
      return deletePendingTransaction(entry.txnId);
    }
    if (entry.action === 'note') {
      await updateTransaction(
        entry.txnId,
        entry.note ? { note: entry.note, status: 'confirmed' } : { status: 'confirmed' },
      );
      return true;
    }
    if (entry.action.startsWith(QUICK_PREFIX)) {
      return updatePendingTransaction(entry.txnId, {
        category_slug: entry.categorySlug,
        type: entry.type,
        note: entry.note,
        status: 'confirmed',
      });
    }
    // Unrecognized action — nothing to apply; don't retry it forever.
    return false;
  }, []);

  // Drain the durable queue: attempt every entry, removing only the ones that
  // succeed. Notifies the rest of the app once if anything actually applied.
  const drainPendingActions = useCallback(async () => {
    let appliedAny = false;
    await drainActions(async (entry) => {
      if (await applyPendingAction(entry)) appliedAny = true;
    });
    if (appliedAny) notifyTxnsChanged();
  }, [applyPendingAction, notifyTxnsChanged]);

  // Handle a notification response: an action-button tap (Confirm/Edit/Reject)
  // or a plain body tap. Confirm/Reject/quick/note enqueue a durable action and
  // drain immediately (no app open); Edit and plain taps deep-link into the app.
  const handleResponse = useCallback(
    async (response: Notifications.NotificationResponse) => {
      const data = (response.notification.request.content.data ?? {}) as {
        url?: string;
        txnId?: string;
      };
      const action = response.actionIdentifier;
      const txnId = typeof data.txnId === 'string' ? data.txnId : null;

      if (action === 'confirm' && txnId) {
        // Drop the badge first (instant, local) so it commits before iOS
        // suspends the app, then queue + attempt the DB write. Queuing FIRST
        // means the write survives even if the app is suspended before the
        // request completes — the next drain (foreground/cold start) retries it.
        await decrementBadge();
        await enqueueAction({ txnId, action: 'confirm', at: Date.now() });
        await drainPendingActions();
        return;
      }
      if (action === 'reject' && txnId) {
        await decrementBadge();
        await enqueueAction({ txnId, action: 'reject', at: Date.now() });
        await drainPendingActions();
        return;
      }
      // A user-defined quick action → file the txn into the preset's category /
      // type / note and confirm it, in the background (like Confirm). The
      // RESOLVED fields are queued (not just the preset id), so the action
      // still applies correctly even if the user edits/deletes the preset
      // before this drains.
      if (typeof action === 'string' && action.startsWith(QUICK_PREFIX) && txnId) {
        await decrementBadge();
        const id = action.slice(QUICK_PREFIX.length);
        const preset = quickActionsRef.current.find((q) => q.id === id);
        if (preset) {
          await enqueueAction({
            txnId,
            action,
            categorySlug: preset.categorySlug,
            type: preset.type,
            note: preset.note,
            at: Date.now(),
          });
          await drainPendingActions();
        }
        return;
      }
      // 'note' text-input action → attach the typed note (if any) and confirm.
      if (action === 'note' && txnId) {
        await decrementBadge();
        const typed = typeof response.userText === 'string' ? response.userText.trim() : '';
        await enqueueAction({
          txnId,
          action: 'note',
          note: typed || undefined,
          at: Date.now(),
        });
        await drainPendingActions();
        return;
      }
      // 'edit' action → open the app on the Pending tab AND open the edit sheet
      // for this specific transaction (via the `edit` param the screen reads).
      if (action === 'edit' && txnId) {
        router.push({ pathname: '/(tabs)/pending', params: { edit: txnId } } as never);
        return;
      }
      // A plain body tap → open the app at the deep link (the Pending list).
      if (typeof data.url === 'string') {
        router.push(data.url as never);
      }
    },
    [router, decrementBadge, drainPendingActions],
  );

  // Re-apply the LAST notification response on cold start and on every
  // foreground. iOS does not reliably run background action handlers
  // (Confirm/Reject use opensAppToForeground:false), so the action often doesn't
  // execute until the app is opened — this makes it take effect then. Deduped by
  // notification id + action so we never re-run (re-navigate / re-reject) the
  // same response twice.
  const handledResponseKeyRef = useRef<string | null>(null);
  const responseKey = (r: Notifications.NotificationResponse) =>
    `${r.notification.request.identifier}|${r.actionIdentifier}`;
  const processLastResponse = useCallback(async () => {
    const r = await Notifications.getLastNotificationResponseAsync();
    if (!r) return;
    const key = responseKey(r);
    if (handledResponseKeyRef.current === key) return;
    handledResponseKeyRef.current = key;
    await handleResponse(r);
  }, [handleResponse]);
  // The root navigator is mounted only once this has a `key`. Navigating before
  // then — which is exactly what a cold-start notification tap did, while the
  // loading screen is up and the <Stack> isn't mounted yet — leaves the router
  // stuck and hangs the app on an infinite spinner.
  const navState = useRootNavigationState();
  const navReady = !!navState?.key;
  const { user, loading } = useSession();
  // Track which user id we've already registered so we don't repeat on re-renders.
  const registeredUserIdRef = useRef<string | null>(null);

  // ------------------------------------------------------------------
  // Register the SMS-pending action category shown on long-press:
  // Confirm · <user quick actions> · Add note · Edit · Reject. Pure JS via
  // expo-notifications → OTA-able. Re-registered when the locale, the user's
  // quick-action presets, OR the category registry (custom categories
  // hydrating in) change so the buttons stay current.
  // ------------------------------------------------------------------
  useEffect(() => {
    void Notifications.setNotificationCategoryAsync(SMS_PENDING_CATEGORY, [
      // Confirm / quick actions / note / Reject act in the BACKGROUND (no app
      // open); Edit opens the app.
      {
        identifier: 'confirm',
        buttonTitle: t('confirm', locale),
        options: { opensAppToForeground: false },
      },
      // One button per user preset: files the txn into its category/type/note.
      ...quickActions.map((q) => ({
        identifier: `${QUICK_PREFIX}${q.id}`,
        buttonTitle: q.note.trim().length > 0
          ? `${categoryLabel(q.categorySlug, locale)} · ${q.note.trim()}`
          : categoryLabel(q.categorySlug, locale),
        options: { opensAppToForeground: false },
      })),
      // Type a note right on the notification, then confirm.
      {
        identifier: 'note',
        buttonTitle: t('notifActions.addNote', locale),
        textInput: {
          submitButtonTitle: t('save', locale),
          placeholder: t('notifActions.notePlaceholder', locale),
        },
        options: { opensAppToForeground: false },
      },
      {
        identifier: 'edit',
        buttonTitle: t('edit', locale),
        options: { opensAppToForeground: true },
      },
      {
        identifier: 'reject',
        buttonTitle: t('reject', locale),
        options: { opensAppToForeground: false, isDestructive: true },
      },
    ]).catch(() => {
      /* best-effort */
    });
  }, [locale, quickActions, categoriesVersion]);

  // ------------------------------------------------------------------
  // Taps / action buttons while the app is RUNNING (foreground / background):
  // the navigator is already mounted, so act immediately.
  // ------------------------------------------------------------------
  useEffect(() => {
    const subscription = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        // Mark handled so the foreground re-check below doesn't run it again.
        handledResponseKeyRef.current = responseKey(response);
        void handleResponse(response);
      },
    );
    return () => {
      subscription.remove();
    };
  }, [handleResponse]);

  // ------------------------------------------------------------------
  // COLD START + FOREGROUND: apply the last notification action once the
  // navigator is mounted and the session is resolved (so the DB write is
  // authenticated), and re-check every time the app returns to the foreground.
  // ------------------------------------------------------------------
  useEffect(() => {
    if (!navReady || loading) return;
    void processLastResponse();
    // Also drain the durable action queue here: this is the first point the
    // session is guaranteed authenticated, so any Confirm/Reject/quick/note
    // write that failed in the background (offline, or the app got suspended
    // mid-request) gets retried now instead of staying lost.
    void drainPendingActions();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        void processLastResponse();
        void drainPendingActions();
      }
    });
    return () => sub.remove();
  }, [navReady, loading, processLastResponse, drainPendingActions]);

  // ------------------------------------------------------------------
  // Token registration — once per signed-in user
  // ------------------------------------------------------------------
  useEffect(() => {
    // Clear the guard on sign-out so the next sign-in re-registers.
    if (!user) {
      registeredUserIdRef.current = null;
      return;
    }
    if (registeredUserIdRef.current === user.id) return;

    registeredUserIdRef.current = user.id;
    void registerForPushNotificationsAsync(user.id).then((token) => {
      if (!token) {
        // Registration failed — clear the guard so it retries on next effect run
        // (e.g. when the app returns to foreground).
        console.warn('[Notifications] Registration returned no token — will retry on next foreground.');
        registeredUserIdRef.current = null;
      }
    });
    // Provision the SMS-ingest token into the Keychain for the App Intent.
    void ensureIngestToken();
  }, [user]);

  // Retry push token registration when the app comes to foreground (if the
  // previous attempt failed, registeredUserIdRef will be null).
  useEffect(() => {
    if (!user) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      if (registeredUserIdRef.current === user.id) return;
      registeredUserIdRef.current = user.id;
      void registerForPushNotificationsAsync(user.id).then((token) => {
        if (!token) {
          registeredUserIdRef.current = null;
        }
      });
    });
    return () => sub.remove();
  }, [user]);
}
