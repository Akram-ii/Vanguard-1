import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '../../shared/types';
import { useAuth } from '../auth/AuthProvider';
import { SEMESTER } from '../constants';
import { mapSessionRow, supabase } from '../supabase';

export function useSessions() {
  const { claims, user, loading: authLoading } = useAuth();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const refetchRef = useRef<(() => void) | null>(null);

  // Stable accessor: the ref is filled inside the fetch effect, so returning
  // `refetchRef.current` directly would hand consumers a stale `null`.
  const refetch = useCallback(() => {
    refetchRef.current?.();
  }, []);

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

    let cancelled = false;
    setLoading(true);
    setError(null);

    if (claims.role === 'A1' && !(claims.groupeIds || []).length) {
      setSessions([]);
      setLoading(false);
      return;
    }

    let debounceTimer: number | undefined;

    const fetchSessions = async (silent = false) => {
      if (!silent) setLoading(true);
      let query = supabase
        .from('seances')
        .select('*')
        .eq('semestre', SEMESTER)
        .order('jour', { ascending: true })
        .order('heure_debut', { ascending: true });

      if (claims.role === 'A1') {
        query = query.in('groupe_id', claims.groupeIds || []).neq('statut', 'brouillon');
      } else if (claims.role === 'A2') {
        query = query.eq('enseignant_id', user.uid).neq('statut', 'brouillon');
      } else if (claims.role === 'N1' && claims.departement) {
        query = query.eq('departement', claims.departement);
      } else if (claims.role === 'N2' && claims.faculte) {
        query = query.eq('faculte', claims.faculte).neq('statut', 'brouillon');
      } else if (claims.role === 'A3' || claims.role === 'N3') {
        query = query.neq('statut', 'brouillon');
      }

      const { data, error: fetchError } = await query;
      if (cancelled) return;
      if (fetchError) {
        setError(fetchError.message);
      } else {
        setError(null);
        setSessions((data || []).map((row) => mapSessionRow(row)));
      }
      setLoading(false);
    };

    refetchRef.current = () => {
      void fetchSessions(true);
    };

    void fetchSessions(false);

    const scheduleRefetch = () => {
      window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        void fetchSessions(true);
      }, 100);
    };

    // Unfiltered on table so INSERT, UPDATE, and DELETE all trigger live UI updates.
    const channel = supabase
      .channel(`seances:${SEMESTER}:${user.uid}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'seances' },
        scheduleRefetch,
      )
      .subscribe();

    return () => {
      cancelled = true;
      window.clearTimeout(debounceTimer);
      void supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, scopeKey]);

  return { sessions, loading, error, refetch };
}