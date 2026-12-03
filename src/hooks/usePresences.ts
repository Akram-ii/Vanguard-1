import { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import type { Presence } from '../../shared/types';
import { db } from '../firebase';
import { withId } from '../utils/firestore';

export function usePresences(seanceId: string | undefined) {
  const [presences, setPresences] = useState<Presence[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!seanceId) return;
    setLoading(true);
    const q = query(collection(db, 'presences'), where('seanceId', '==', seanceId));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        setPresences(snap.docs.map((doc) => (withId<Presence>(doc.id, doc.data()))));
        setLoading(false);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      },
    );
    return unsubscribe;
  }, [seanceId]);

  return { presences, loading, error };
}
