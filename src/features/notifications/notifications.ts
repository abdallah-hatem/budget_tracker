/**
 * notifications.ts
 *
 * Configures the foreground notification handler (module-level side-effect)
 * and exports `registerForPushNotificationsAsync` which:
 *   1. Requests OS permission
 *   2. Fetches the Expo push token (requires a physical device + EAS projectId)
 *   3. Upserts the token into public.push_tokens via Supabase
 *
 * Designed to never throw: every failure path returns null so the app
 * stays alive even when running in Expo Go / simulator / no EAS link.
 */

import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { supabase } from '@/src/lib/supabase';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;

// ---------------------------------------------------------------------------
// Foreground handler — set once at module load.
// SDK 54 keys: shouldShowBanner + shouldShowList (replaces legacy shouldShowAlert).
// ---------------------------------------------------------------------------
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    // Apply the notification's badge (= pending count) even in the foreground, so
    // the app-icon badge tracks pending items as they arrive.
    shouldSetBadge: true,
  }),
});

// ---------------------------------------------------------------------------
// registerForPushNotificationsAsync
// ---------------------------------------------------------------------------
export async function registerForPushNotificationsAsync(
  userId: string,
): Promise<string | null> {
  try {
    console.log('[Notifications] Starting registration for user:', userId);
    console.log('[Notifications] Supabase URL:', supabaseUrl);

    // Android: create a notification channel so banners are visible.
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Default',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }

    // Request permission if not already granted.
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') {
      console.warn('[Notifications] Permission denied. Status:', finalStatus);
      return null;
    }
    console.log('[Notifications] Permission granted.');

    if (!Device.isDevice) {
      console.log('[Notifications] Not a physical device — skipping push token.');
      return null;
    }
    console.log('[Notifications] Physical device confirmed.');

    // Resolve EAS projectId.
    const projectId: string | undefined =
      Constants.expoConfig?.extra?.eas?.projectId ??
      Constants.easConfig?.projectId;

    if (!projectId) {
      console.warn('[Notifications] No EAS projectId. Skipping push token.');
      return null;
    }
    console.log('[Notifications] ProjectId:', projectId);

    // Verify we have a valid Supabase session before attempting the upsert.
    console.log('[Notifications] Checking Supabase session...');
    const {
      data: { session },
      error: sessionError,
    } = await supabase.auth.getSession();
    console.log('[Notifications] Session:', {
      hasSession: !!session,
      sessionUserId: session?.user?.id,
      sessionError: sessionError?.message,
      matchesTarget: session?.user?.id === userId,
    });
    if (sessionError || !session?.user) {
      console.error('[Notifications] *** NO VALID SESSION — aborting push registration ***');
      return null;
    }
    if (session.user.id !== userId) {
      console.error('[Notifications] *** SESSION USER MISMATCH — aborting ***');
      return null;
    }

    // Fetch the Expo push token.
    let token: string;
    try {
      console.log('[Notifications] Fetching Expo push token...');
      const tokenData = await Notifications.getExpoPushTokenAsync({ projectId });
      token = tokenData.data;
      console.log('[Notifications] Push token:', token.substring(0, 40) + '...');
    } catch (tokenErr) {
      console.error('[Notifications] *** getExpoPushTokenAsync FAILED ***', tokenErr);
      return null;
    }

    // Upsert to push_tokens (RLS: auth.uid() must equal user_id).
    try {
      console.log('[Notifications] Upserting to push_tokens...');
      const { data, error } = await supabase
        .from('push_tokens')
        .upsert(
          { user_id: userId, token, platform: Platform.OS },
          { onConflict: 'token' },
        )
        .select('id');

      if (error) {
        console.error('[Notifications] *** UPSERT FAILED ***', {
          code: error.code,
          message: error.message,
          details: error.details,
          hint: error.hint,
        });
        if (
          error.code === '42501' ||
          error.message?.includes('row-level security') ||
          error.message?.includes('JWT')
        ) {
          console.error('[Notifications] *** RLS VIOLATION — likely stale/wrong session ***');
        }
        return null;
      }
      console.log('[Notifications] ✅ Push token upserted. Row id:', data?.[0]?.id);
    } catch (upsertErr) {
      console.error('[Notifications] *** UPSERT THREW ***', upsertErr);
      return null;
    }

    return token;
  } catch (err) {
    console.error('[Notifications] registerForPushNotificationsAsync FATAL:', err);
    return null;
  }
}
