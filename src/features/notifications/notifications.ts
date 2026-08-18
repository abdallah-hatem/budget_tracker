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
import { Platform, Alert } from 'react-native';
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
    const steps: string[] = [];
    steps.push(`URL: ${supabaseUrl ?? 'MISSING'}`);
    steps.push(`User: ${userId}`);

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
    steps.push(`Permission: ${finalStatus}`);
    if (finalStatus !== 'granted') {
      Alert.alert('Push Debug', steps.join('\n'));
      return null;
    }

    if (!Device.isDevice) {
      steps.push('Not a physical device');
      Alert.alert('Push Debug', steps.join('\n'));
      return null;
    }
    steps.push('Physical device: yes');

    // Resolve EAS projectId.
    const projectId: string | undefined =
      Constants.expoConfig?.extra?.eas?.projectId ??
      Constants.easConfig?.projectId;
    steps.push(`ProjectId: ${projectId ?? 'MISSING'}`);
    if (!projectId) {
      Alert.alert('Push Debug', steps.join('\n'));
      return null;
    }

    // Verify we have a valid Supabase session before attempting the upsert.
    const {
      data: { session },
      error: sessionError,
    } = await supabase.auth.getSession();
    steps.push(`Session: ${!!session} | userId: ${session?.user?.id ?? 'none'}`);
    steps.push(`SessionError: ${sessionError?.message ?? 'none'}`);
    steps.push(`Match: ${session?.user?.id === userId}`);
    if (sessionError || !session?.user) {
      steps.push('*** NO VALID SESSION ***');
      Alert.alert('Push Debug — FAILED', steps.join('\n'));
      return null;
    }
    if (session.user.id !== userId) {
      steps.push('*** USER MISMATCH ***');
      Alert.alert('Push Debug — FAILED', steps.join('\n'));
      return null;
    }

    // Fetch the Expo push token.
    let token: string;
    try {
      const tokenData = await Notifications.getExpoPushTokenAsync({ projectId });
      token = tokenData.data;
      steps.push(`Token: ${token.substring(0, 30)}...`);
    } catch (tokenErr) {
      steps.push(`*** TOKEN FETCH FAILED: ${tokenErr} ***`);
      Alert.alert('Push Debug — FAILED', steps.join('\n'));
      return null;
    }

    // Upsert to push_tokens (RLS: auth.uid() must equal user_id).
    const { data, error } = await supabase
      .from('push_tokens')
      .upsert(
        { user_id: userId, token, platform: Platform.OS },
        { onConflict: 'token' },
      )
      .select('id');

    if (error) {
      steps.push(`*** UPSERT FAILED: ${error.code} ${error.message} ***`);
      Alert.alert('Push Debug — FAILED', steps.join('\n'));
      return null;
    }
    steps.push(`✅ Upserted! Row: ${data?.[0]?.id}`);
    Alert.alert('Push Debug — OK', steps.join('\n'));

    return token;
  } catch (err) {
    Alert.alert('Push Debug — CRASH', String(err));
    return null;
  }
}
