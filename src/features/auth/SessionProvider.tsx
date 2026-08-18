import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/src/lib/supabase';

export interface Profile {
  id: string;
  display_name: string | null;
  locale: 'ar' | 'en';
  currency: string;
  /** Set when the user soft-deleted their account; gates them out of the app. */
  deleted_at: string | null;
}

export interface SessionContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  /** Optimistically patch the in-memory profile (e.g. locale) so the whole UI
   *  reacts immediately, without waiting for a refetch / app restart. */
  updateProfile: (patch: Partial<Profile>) => void;
}

const SessionContext = createContext<SessionContextValue>({
  session: null,
  user: null,
  profile: null,
  loading: true,
  updateProfile: () => {},
});

async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, display_name, locale, currency, deleted_at')
    .eq('id', userId)
    .maybeSingle();
  if (error) {
    // Profile may not exist yet right after sign-up (trigger lag); fail soft.
    return null;
  }
  return (data as Profile) ?? null;
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  // Track whether the first getSession() has succeeded so we don't false-positive
  // on the initial SIGNED_OUT event that fires before the first session check.
  const hasLoadedRef = useRef(false);

  useEffect(() => {
    let active = true;

    async function applySession(next: Session | null) {
      if (!active) return;
      if (next?.user) {
        const p = await fetchProfile(next.user.id);
        if (!active) return;
        if (p?.deleted_at) {
          setSession(null);
          setProfile(null);
          setLoading(false);
          void supabase.auth.signOut();
          return;
        }
        setSession(next);
        setProfile(p);
      } else {
        setSession(null);
        setProfile(null);
      }
      hasLoadedRef.current = true;
      if (active) setLoading(false);
    }

    // Initial load — tolerate network errors so an OTA reload over a flaky
    // connection doesn't immediately log the user out.
    supabase.auth.getSession().then(({ data, error }) => {
      if (data.session) {
        void applySession(data.session);
      } else if (error) {
        // Network or transient error — stay in loading state so the user
        // sees the spinner instead of being bounced to the sign-in screen.
        // The onAuthStateChange listener below will pick up the session if
        // the network recovers.
        if (active) setLoading(true);
      } else {
        void applySession(null);
      }
    });

    // React to future auth events (sign-in, sign-out, token refresh).
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      // During OTA reloads the token-refresh fetch can fail with a network
      // error, causing Supabase to emit SIGNED_OUT even though the refresh
      // token is still valid in AsyncStorage.  Ignore SIGNED_OUT until we've
      // completed at least one successful session check — the initial
      // getSession() will resolve the real state.
      if (event === 'SIGNED_OUT' && !hasLoadedRef.current) return;
      void applySession(nextSession);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const updateProfile = useCallback((patch: Partial<Profile>) => {
    setProfile((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const value = useMemo<SessionContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      loading,
      updateProfile,
    }),
    [session, profile, loading, updateProfile],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  return useContext(SessionContext);
}
