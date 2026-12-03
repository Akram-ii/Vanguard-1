import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import QRCode from 'qrcode';
import type { AuthUser } from '../auth.js';
import type { Presence, PresenceValidation, Session } from '../../shared/types.js';
import { db } from '../firebase.js';
import { canRecordAttendance } from '../rbac.js';
import { HttpError, sessionEnd, withId } from '../utils.js';
import { writeAudit } from './audit.js';
import { notifyUser } from './notifications.js';
import { getSession } from './sessions.js';

const SECRET = process.env.QR_SECRET || 'dev-only-change-me-in-production';
const TTL_SECONDS = Number(process.env.QR_TOKEN_TTL_SECONDS || 90);
const WINDOW_MINUTES = Number(process.env.QR_SCAN_WINDOW_MINUTES || 15);
const PUBLIC_URL = (process.env.APP_PUBLIC_URL || 'http://localhost:5173').replace(/\/$/, '');

interface QrPayload {
  sid: string;
  iat: number;
  exp: number;
  jti: string;
}

function sign(encoded: string): string {
  return createHmac('sha256', SECRET).update(encoded).digest('base64url');
}

function issueSignedToken(sessionId: string): { token: string; payload: QrPayload } {
  const now = Date.now();
  const payload: QrPayload = {
    sid: sessionId,
    iat: now,
    exp: now + TTL_SECONDS * 1000,
    jti: randomUUID(),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  return { token: `${encoded}.${sign(encoded)}`, payload };
}

function verifySignedToken(token: string): QrPayload {
  const [encoded, signature] = token.split('.');
  if (!encoded || !signature) throw new HttpError(401, 'Jeton QR invalide.');
  const expected = sign(encoded);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    throw new HttpError(401, 'Jeton QR invalide.');
  }
  let payload: QrPayload;
  try {
    payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as QrPayload;
  } catch {
    throw new HttpError(401, 'Jeton QR invalide.');
  }
  const now = Date.now();
  if (!payload.sid || !payload.exp || payload.exp < now) {
    throw new HttpError(409, 'Jeton QR expiré. Scannez le QR affiché par l’enseignant.');
  }
  if (payload.iat > now + 60_000) {
    throw new HttpError(401, 'Jeton QR invalide.');
  }
  return payload;
}

function assertScanWindow(session: Session): void {
  const start = new Date(`${session.jour}T${session.creneau.debut}:00`);
  const end = sessionEnd(session);
  const margin = WINDOW_MINUTES * 60_000;
  const now = new Date();
  if (now.getTime() < start.getTime() - margin) {
    throw new HttpError(409, 'Le scan QR n’est pas encore ouvert pour cette séance.');
  }
  if (now.getTime() > end.getTime() + margin) {
    throw new HttpError(409, 'La fenêtre de scan QR est fermée pour cette séance.');
  }
}

function assertPublished(session: Session): void {
  if (session.statut !== 'publiee' && session.statut !== 'rattrapage') {
    throw new HttpError(409, 'La séance doit être publiée avant l’appel QR.');
  }
}

export async function issueQrToken(
  sessionId: string,
  actor: AuthUser,
): Promise<{
  token: string;
  expiresAt: string;
  scanUrl: string;
  dataUrl: string;
  ttlSeconds: number;
  windowMinutes: number;
}> {
  const session = await getSession(sessionId);
  if (!canRecordAttendance(actor, session)) {
    throw new HttpError(403, 'Seul l’enseignant titulaire peut afficher le QR de cette séance.');
  }
  assertPublished(session);
  assertScanWindow(session);
  const { token, payload } = issueSignedToken(sessionId);
  const scanUrl = `${PUBLIC_URL}/scan?token=${encodeURIComponent(token)}`;
  const dataUrl = await QRCode.toDataURL(scanUrl, {
    width: 360,
    margin: 1,
    color: { dark: '#0f2742', light: '#ffffff' },
  });
  return {
    token,
    expiresAt: new Date(payload.exp).toISOString(),
    scanUrl,
    dataUrl,
    ttlSeconds: TTL_SECONDS,
    windowMinutes: WINDOW_MINUTES,
  };
}

export async function scanQr(
  token: string,
  actor: AuthUser,
): Promise<{ presence: Presence; session: Session; duplicate: boolean }> {
  if (actor.role !== 'A1') {
    throw new HttpError(403, 'Seul un étudiant peut scanner une présence.');
  }
  const payload = verifySignedToken(token);
  const session = await getSession(payload.sid);
  assertPublished(session);
  if (session.appelClosAt) {
    throw new HttpError(409, 'L’appel est déjà clôturé pour cette séance.');
  }
  if (!(actor.groupeIds || []).includes(session.groupeId)) {
    throw new HttpError(403, 'Vous n’êtes pas inscrit au groupe de cette séance.');
  }
  assertScanWindow(session);

  const userSnap = await db.collection('users').doc(actor.uid).get();
  const nom = String(userSnap.data()?.nom || actor.email || 'Étudiant');
  const presenceId = `${session.id}_${actor.uid}`;
  const presenceRef = db.collection('presences').doc(presenceId);
  const existing = await presenceRef.get();
  if (existing.exists) {
    const presence = withId<Presence>(existing.id, existing.data());
    if (presence.mode === 'qr' && presence.validation === 'en_attente') {
      return { presence, session, duplicate: true };
    }
    throw new HttpError(409, 'Une présence a déjà été enregistrée pour cette séance.');
  }

  const horodatage = new Date().toISOString();
  const presence: Presence = {
    id: presenceId,
    seanceId: session.id,
    etudiantId: actor.uid,
    etudiantNom: nom,
    statut: 'present',
    mode: 'qr',
    validation: 'en_attente',
    horodatage,
    moduleId: session.moduleId,
    groupeId: session.groupeId,
    enseignantId: session.enseignantId,
    departement: session.departement,
    faculte: session.faculte,
  };

  try {
    await presenceRef.create(presence);
  } catch (error) {
    // Two scans can race; the deterministic id makes one of them idempotent.
    const raced = await presenceRef.get();
    if (raced.exists) {
      const racedPresence = withId<Presence>(raced.id, raced.data());
      if (racedPresence.mode === 'qr' && racedPresence.validation === 'en_attente') {
        return { presence: racedPresence, session, duplicate: true };
      }
    }
    throw error;
  }

  await writeAudit({
    actor,
    action: 'QR_SCAN_EN_ATTENTE',
    entite: 'seance',
    entiteId: session.id,
    metadata: { presenceId, etudiantId: actor.uid, tokenId: payload.jti },
  });
  return { presence, session, duplicate: false };
}

export async function validateQrScan(params: {
  sessionId: string;
  etudiantId: string;
  decision: Extract<PresenceValidation, 'validee' | 'refusee'>;
  actor: AuthUser;
}): Promise<Presence> {
  const { sessionId, etudiantId, decision, actor } = params;
  const session = await getSession(sessionId);
  if (!canRecordAttendance(actor, session)) {
    throw new HttpError(403, 'Seul l’enseignant titulaire peut valider les scans.');
  }
  assertPublished(session);
  if (session.appelClosAt) {
    throw new HttpError(409, 'L’appel est déjà clôturé.');
  }

  const ref = db.collection('presences').doc(`${sessionId}_${etudiantId}`);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpError(404, 'Scan introuvable.');
  const presence = withId<Presence>(snap.id, snap.data());
  if (presence.mode !== 'qr' || presence.validation !== 'en_attente') {
    throw new HttpError(409, 'Ce scan a déjà été traité.');
  }

  const now = new Date().toISOString();
  const patch = {
    statut: decision === 'validee' ? 'present' : 'absent',
    validation: decision,
    valideeAt: now,
    valideePar: actor.uid,
  } as const;
  await ref.set(patch, { merge: true });
  const updated = { ...presence, ...patch };

  await notifyUser(
    etudiantId,
    {
      type: 'systeme',
      titre: decision === 'validee' ? 'Présence QR validée' : 'Présence QR refusée',
      message:
        decision === 'validee'
          ? `Votre présence en ${session.moduleIntitule} (${session.jour}) a été validée.`
          : `Votre présence en ${session.moduleIntitule} (${session.jour}) n’a pas été validée.`,
      lien: '/mes-absences',
    },
    `qr_${presence.id}`,
  );
  await writeAudit({
    actor,
    action: decision === 'validee' ? 'QR_PRESENCE_VALIDEE' : 'QR_PRESENCE_REFUSEE',
    entite: 'seance',
    entiteId: sessionId,
    metadata: { etudiantId, presenceId: presence.id },
  });
  return updated;
}
