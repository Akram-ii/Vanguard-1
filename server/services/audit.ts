import type { AuthUser } from '../auth.js';
import { db } from '../firebase.js';

export async function writeAudit(params: {
  actor: AuthUser;
  action: string;
  entite: string;
  entiteId: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const { actor, action, entite, entiteId, metadata = {} } = params;
  let nom = actor.email || actor.uid;
  try {
    const snap = await db.collection('users').doc(actor.uid).get();
    if (snap.exists) nom = snap.data()?.nom || nom;
  } catch {
    // Audit must never block the main action.
  }

  await db.collection('auditLogs').add({
    acteurId: actor.uid,
    acteurNom: nom,
    action,
    entite,
    entiteId,
    metadata,
    departement: actor.departement || null,
    faculte: actor.faculte || null,
    createdAt: new Date().toISOString(),
  });
}
