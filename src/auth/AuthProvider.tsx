import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session } from '@supabase/supabase-js';
import type { AuthClaims, Role, UserProfile } from '../../shared/types';
import { apiFetch } from '../api';
import { supabase } from '../supabase';

export interface AuthSessionUser {
  uid: string;
  email?: string;
}

interface MeResponse extends AuthClaims {
  uid: string;
  email?: string;
  profile: (UserProfile & { id: string }) | null;
}

interface AuthContextValue {
  user: AuthSessionUser | null;
  claims: AuthClaims | null;
  profile: MeResponse['profile'];
  role: Role | null;
  loading: boolean;
  error: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function extractClaims(session: Session | null): AuthClaims | null {
  const meta = (session?.user?.app_metadata || {}) as Partial<AuthClaims>;
  if (!meta.role) return null;
  return {
    role: meta.role,
    departement: meta.departement,
    faculte: meta.faculte,
    groupeIds: Array.isArray(meta.groupeIds) ? meta.groupeIds : undefined,
    moduleIds: Array.isArray(meta.moduleIds) ? meta.moduleIds : undefined,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthSessionUser | null>(null);
  const [claims, setClaims] = useState<AuthClaims | null>(null);
  const [profile, setProfile] = useState<MeResponse['profile']>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const applySession = (session: Session | null) => {
      if (!active) return;
      setError(null);
      if (!session?.user) {
        setUser(null);
        setClaims(null);
        setProfile(null);
        setLoading(false);
        return;
      }
      if (session.access_token) {
        void supabase.realtime.setAuth(session.access_token);
      }
      const nextClaims = extractClaims(session);
      if (!nextClaims) {
        setUser({ uid: session.user.id, email: session.user.email });
        setClaims(null);
        setProfile(null);
        setError('Ce compte n’a pas de rôle. Lancez « npm run seed » puis reconnectez-vous.');
        setLoading(false);
        return;
      }
      setUser({ uid: session.user.id, email: session.user.email });
      setClaims(nextClaims);
    };

    void supabase.auth.getSession().then(({ data }) => {
      applySession(data.session);
    });

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      applySession(session);
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!user || !claims) return;
    let active = true;

    const loadMe = (silent = false) => {
      if (!silent) setLoading(true);
      apiFetch<MeResponse>('/me')
        .then((me) => {
          if (!active) return;
          setProfile(me.profile);
          setClaims({
            role: me.role,
            departement: me.departement,
            faculte: me.faculte,
            groupeIds: me.groupeIds,
            moduleIds: me.moduleIds,
          });
        })
        .catch((err) => {
          if (!active) return;
          setProfile(null);
          setError(err instanceof Error ? err.message : 'Erreur de connexion.');
        })
        .finally(() => {
          if (active && !silent) setLoading(false);
        });
    };

    loadMe(false);

    const channel = supabase
      .channel(`profile:${user.uid}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'users',
          filter: `id=eq.${user.uid}`,
        },
        () => {
          loadMe(true);
        },
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [user?.uid, claims?.role]);

  const signIn = useCallback(async (email: string, password: string) => {
    setError(null);
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    if (signInError) throw new Error(signInError.message);
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      claims,
      profile,
      role: claims?.role || null,
      loading,
      error,
      signIn,
      signOut,
    }),
    [user, claims, profile, loading, error, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth doit être utilisé dans AuthProvider.');
  return context;
}
