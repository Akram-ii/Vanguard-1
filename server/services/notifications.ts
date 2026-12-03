import { db } from '../firebase.js';

export interface NotificationInput {
  type: 'edt_publie' | 'justificatif' | 'seuil' | 'systeme';
  titre: string;
  message: string;
  lien?: string;
}

export async function notifyUser(
  uid: string,
  input: NotificationInput,
  deterministicId?: string,
): Promise<void> {
  const ref = deterministicId
    ? db.collection('users').doc(uid).collection('notifications').doc(deterministicId)
    : db.collection('users').doc(uid).collection('notifications').doc();

  if (deterministicId) {
    const existing = await ref.get();
    if (existing.exists) return;
  }

  await ref.set({
    type: input.type,
    titre: input.titre,
    message: input.message,
    lien: input.lien || null,
    readAt: null,
    createdAt: new Date().toISOString(),
  });
}

export async function notifyN1Department(
  departement: string,
  input: NotificationInput,
  deterministicPrefix?: string,
): Promise<void> {
  const users = await db
    .collection('users')
    .where('profil', '==', 'N1')
    .where('departement', '==', departement)
    .get();

  await Promise.all(
    users.docs.map((doc) =>
      notifyUser(
        doc.id,
        input,
        deterministicPrefix ? `${deterministicPrefix}_${doc.id}` : undefined,
      ),
    ),
  );
}
