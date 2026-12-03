import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import type { AuthClaims, Role, UserProfile } from '../../shared/types';
import { apiFetch } from '../api';
import { auth } from '../firebase';

interface MeResponse extends AuthClaims {
  uid: string;
  email?: string;
  profile: (UserProfile & { id: string }) | null;
}

interface AuthContextValue {
  user: User | null;
  claims: AuthClaims | null;
  profile: MeResponse['profile'];
  role: Role | null;
  loading: boolean;
  error: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [claims, setClaims] = useState<AuthClaims | null>(null);
  const [profile, setProfile] = useState<MeResponse['profile']>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!active) return;
      setUser(firebaseUser);
      setError(null);
      if (!firebaseUser) {
        setClaims(null);
        setProfile(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const token = await firebaseUser.getIdTokenResult(true);
        const role = token.claims.role as Role | undefined;
        if (!role) {
          throw new Error(
            'Ce compte n’a pas de rôle. Lancez « npm run seed » puis reconnectez-vous.',
          );
        }
        const me = await apiFetch<MeResponse>('/me');
        if (!active) return;
        setClaims({
          role,
          departement: token.claims.departement as string | undefined,
          faculte: token.claims.faculte as string | undefined,
          groupeIds: token.claims.groupeIds as string[] | undefined,
          moduleIds: token.claims.moduleIds as string[] | undefined,
        });
        setProfile(me.profile);
      } catch (err) {
        if (!active) return;
        setClaims(null);
        setProfile(null);
        setError(err instanceof Error ? err.message : 'Erreur de connexion.');
      } finally {
        if (active) setLoading(false);
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    setError(null);
    await signInWithEmailAndPassword(auth, email, password);
  }, []);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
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
