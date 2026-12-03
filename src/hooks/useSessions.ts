import { useEffect, useMemo, useState } from 'react';
import {
  collection,
  onSnapshot,
  query,
  where,
  type Query,
  type Unsubscribe,
} from 'firebase/firestore';
import type { Session } from '../../shared/types';
import { useAuth } from '../auth/AuthProvider';
import { SEMESTER } from '../constants';
import { db } from '../firebase';
import { withId } from '../utils/firestore';

export function useSessions() {
  const { claims, user, loading: authLoading } = useAuth();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const scopeKey = useMemo(() => {
    if (!claims || !user) return '';
    return [
      claims.role,
      user.uid,
      claims.departement,
      claims.faculte,
      ...(claims.groupeIds || []),
    ].join('|');
  }, [claims, user]);

  useEffect(() => {
    if (authLoading) return;
    if (!claims || !user) {
      setSessions([]);
      setLoading(false);
      return;
    }

    let unsubscribe: Unsubscribe | undefined;
    let cancelled = false;
    setLoading(true);
    setError(null);

    try {
      let q: Query = query(collection(db, 'seances'), where('semestre', '==', SEMESTER));

      if (claims.role === 'A1') {
        const groups = (claims.groupeIds || []).slice(0, 10);
        if (!groups.length) {
          setSessions([]);
          setLoading(false);
          return;
        }
        q = query(q, where('groupeId', 'in', groups));
      } else if (claims.role === 'A2') {
        q = query(q, where('enseignantId', '==', user.uid));
      } else if (claims.role === 'N1' && claims.departement) {
        q = query(q, where('departement', '==', claims.departement));
      } else if (claims.role === 'N2' && claims.faculte) {
        q = query(q, where('faculte', '==', claims.faculte));
      }

      unsubscribe = onSnapshot(
        q,
        (snap) => {
          if (cancelled) return;
          const data = snap.docs
            .map((doc) => (withId<Session>(doc.id, doc.data())))
            .sort(
              (a, b) =>
                a.jour.localeCompare(b.jour) ||
                a.creneau.debut.localeCompare(b.creneau.debut),
            );
          setSessions(data);
          setLoading(false);
        },
        (err) => {
          if (cancelled) return;
          setError(err.message);
          setLoading(false);
        },
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de charger l’emploi du temps.');
      setLoading(false);
    }

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, scopeKey]);

  return { sessions, loading, error };
}
