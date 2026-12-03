import { randomUUID } from 'node:crypto';
import type { AuthUser } from '../auth.js';
import type {
  Group,
  Justification,
  JustificationStatus,
  Presence,
  PresenceStatus,
  Session,
} from '../../shared/types.js';
import { db } from '../firebase.js';
import { canRecordAttendance, canReadSession } from '../rbac.js';
import { HttpError, withId } from '../utils.js';
import { writeAudit } from './audit.js';
import { notifyN1Department, notifyUser } from './notifications.js';
import { checkThresholdForStudent } from './rates.js';
import { getGroup, getModule, getSession } from './sessions.js';

export interface RosterStudent {
  id: string;
  nom: string;
  presence: Presence | null;
}

export async function getRoster(
  sessionId: string,
  actor: AuthUser,
): Promise<{ session: Session; group: Group; students: RosterStudent[] }> {
  const session = await getSession(sessionId);
  if (!canReadSession(actor, session)) {
    throw new HttpError(403, 'Accès à cette séance non autorisé.');
  }
  const group = await getGroup(session.groupeId);
  const presences = await db.collection('presences').where('seanceId', '==', sessionId).get();
  const byStudent = new Map(
    presences.docs.map((doc) => {
      const p = withId<Presence>(doc.id, doc.data());
      return [p.etudiantId, p];
    }),
  );

  return {
    session,
    group,
    students: group.etudiants.map((student) => ({
      ...student,
      presence: byStudent.get(student.id) || null,
    })),
  };
}

export async function saveAttendance(
  sessionId: string,
  records: { etudiantId: string; statut: PresenceStatus }[],
  actor: AuthUser,
): Promise<{ saved: number }> {
  const session = await getSession(sessionId);
  if (!canRecordAttendance(actor, session)) {
    throw new HttpError(403, 'Seul l’enseignant titulaire de la séance peut faire l’appel.');
  }
  if (session.statut === 'brouillon') {
    throw new HttpError(409, 'La séance doit être publiée avant l’appel.');
  }
  if (session.appelClosAt) {
    throw new HttpError(409, 'L’appel est clôturé : les présences ne sont plus modifiables.');
  }
  const group = await getGroup(session.groupeId);
  const allowed = new Set(group.etudiants.map((student) => student.id));
  const seen = new Set<string>();
  for (const record of records) {
    if (!allowed.has(record.etudiantId) || seen.has(record.etudiantId)) {
      throw new HttpError(422, 'Étudiant hors du groupe ou doublon dans l’appel.');
    }
    seen.add(record.etudiantId);
  }

  const existing = await db.collection('presences').where('seanceId', '==', sessionId).get();
  const pendingQr = new Set(
    existing.docs
      .map((doc) => withId<Presence>(doc.id, doc.data()))
      .filter((presence) => presence.mode === 'qr' && presence.validation === 'en_attente')
      .map((presence) => presence.etudiantId),
  );

  const byStudent = new Map(group.etudiants.map((student) => [student.id, student]));
  const batch = db.batch();
  const now = new Date().toISOString();
  let saved = 0;
  for (const record of records) {
    // QR requests are a separate decision: the web save must not silently validate them.
    if (pendingQr.has(record.etudiantId)) continue;
    const student = byStudent.get(record.etudiantId);
    const id = `${sessionId}_${record.etudiantId}`;
    batch.set(
      db.collection('presences').doc(id),
      {
        seanceId: sessionId,
        etudiantId: record.etudiantId,
        etudiantNom: student?.nom || 'Étudiant',
        statut: record.statut,
        mode: 'web',
        validation: 'validee',
        horodatage: now,
        moduleId: session.moduleId,
        groupeId: session.groupeId,
        enseignantId: session.enseignantId,
        departement: session.departement,
        faculte: session.faculte,
      } satisfies Omit<Presence, 'id'>,
      { merge: true },
    );
    saved += 1;
  }
  if (saved > 0) await batch.commit();
  await writeAudit({
    actor,
    action: 'APPEL_ENREGISTRE',
    entite: 'seance',
    entiteId: sessionId,
    metadata: { count: saved, skippedPendingQr: pendingQr.size },
  });
  return { saved };
}

export async function closeAttendance(
  sessionId: string,
  actor: AuthUser,
): Promise<{ absent: number }> {
  const session = await getSession(sessionId);
  if (!canRecordAttendance(actor, session)) {
    throw new HttpError(403, 'Seul l’enseignant titulaire de la séance peut clôturer l’appel.');
  }
  if (session.statut === 'brouillon') {
    throw new HttpError(409, 'La séance doit être publiée avant la clôture.');
  }
  if (session.appelClosAt) {
    throw new HttpError(409, 'L’appel est déjà clôturé.');
  }
  const group = await getGroup(session.groupeId);
  const presences = await db.collection('presences').where('seanceId', '==', sessionId).get();
  const existing = new Map(
    presences.docs.map((doc) => {
      const p = withId<Presence>(doc.id, doc.data());
      return [p.etudiantId, p];
    }),
  );

  const pendingScans = [...existing.values()].filter(
    (presence) => presence.validation === 'en_attente',
  );
  if (pendingScans.length > 0) {
    throw new HttpError(
      409,
      `${pendingScans.length} scan(s) QR en attente. Validez ou refusez-les avant de clôturer.`,
      { pending: pendingScans.map((presence) => presence.etudiantNom) },
    );
  }

  const now = new Date().toISOString();
  const batch = db.batch();
  const missing: { id: string; nom: string }[] = [];
  for (const student of group.etudiants) {
    if (!existing.has(student.id)) {
      missing.push(student);
      const id = `${sessionId}_${student.id}`;
      batch.set(db.collection('presences').doc(id), {
        seanceId: sessionId,
        etudiantId: student.id,
        etudiantNom: student.nom,
        statut: 'absent',
        mode: 'web',
        horodatage: now,
        moduleId: session.moduleId,
        groupeId: session.groupeId,
        enseignantId: session.enseignantId,
        departement: session.departement,
        faculte: session.faculte,
      } satisfies Omit<Presence, 'id'>);
    }
  }
  batch.update(db.collection('seances').doc(sessionId), { appelClosAt: now });
  await batch.commit();

  const absentStudents = group.etudiants.filter((student) => {
    const presence = existing.get(student.id);
    return missing.some((m) => m.id === student.id) || presence?.statut === 'absent';
  });

  for (const student of absentStudents) {
    await checkThresholdForStudent({
      studentId: student.id,
      studentName: student.nom,
      moduleId: session.moduleId,
      groupId: session.groupeId,
      actor,
    });
  }

  await writeAudit({
    actor,
    action: 'APPEL_CLOTURE',
    entite: 'seance',
    entiteId: sessionId,
    metadata: { absents: absentStudents.length, ajoutes: missing.length },
  });
  return { absent: absentStudents.length };
}

export async function submitJustification(params: {
  presenceId: string;
  actor: AuthUser;
  fichier: string;
  fichierNom: string;
}): Promise<Justification> {
  const { presenceId, actor, fichier, fichierNom } = params;
  const presenceSnap = await db.collection('presences').doc(presenceId).get();
  if (!presenceSnap.exists) throw new HttpError(404, 'Absence introuvable.');
  const presence = withId<Presence>(presenceSnap.id, presenceSnap.data());
  if (actor.role !== 'A1' || presence.etudiantId !== actor.uid) {
    throw new HttpError(403, 'Vous ne pouvez justifier que vos propres absences.');
  }
  if (presence.statut !== 'absent') {
    throw new HttpError(422, 'Cette présence n’est pas une absence.');
  }

  const existing = await db
    .collection('justificatifs')
    .where('presenceId', '==', presenceId)
    .get();
  const blocking = existing.docs
    .map((doc) => doc.data() as Justification)
    .find((j) => j.statut === 'en_attente' || j.statut === 'accepte');
  if (blocking) {
    throw new HttpError(409, 'Un justificatif est déjà en attente ou accepté pour cette absence.');
  }

  const [session, module, group] = await Promise.all([
    getSession(presence.seanceId),
    getModule(presence.moduleId),
    getGroup(presence.groupeId),
  ]);
  const student = group.etudiants.find((s) => s.id === actor.uid);
  const now = new Date().toISOString();
  const justification: Justification = {
    id: `JUST-${randomUUID()}`,
    presenceId,
    seanceId: presence.seanceId,
    etudiantId: actor.uid,
    etudiantNom: student?.nom || presence.etudiantNom,
    moduleId: presence.moduleId,
    moduleIntitule: module.intitule,
    fichier,
    fichierNom,
    statut: 'en_attente',
    motif: '',
    validateurId: null,
    submittedAt: now,
    decidedAt: null,
    departement: session.departement,
    faculte: session.faculte,
    enseignantId: session.enseignantId,
    seanceDate: session.jour,
  };
  await db.collection('justificatifs').doc(justification.id).set(justification);
  await notifyN1Department(session.departement, {
    type: 'justificatif',
    titre: 'Nouveau justificatif',
    message: `${justification.etudiantNom} a déposé un justificatif pour ${module.intitule}.`,
    lien: '/justificatifs',
  });
  await writeAudit({
    actor,
    action: 'JUSTIFICATIF_DEPOSE',
    entite: 'justificatif',
    entiteId: justification.id,
    metadata: { presenceId, moduleId: module.id },
  });
  return justification;
}

export async function listJustifications(
  actor: AuthUser,
  statut?: JustificationStatus,
): Promise<Justification[]> {
  if (!['N1', 'N2', 'N3'].includes(actor.role)) {
    throw new HttpError(403, 'Accès non autorisé aux justificatifs.');
  }
  let query = db.collection('justificatifs') as FirebaseFirestore.Query;
  if (actor.role === 'N1') {
    if (!actor.departement) throw new HttpError(403, 'Département non configuré.');
    query = query.where('departement', '==', actor.departement);
  } else if (actor.role === 'N2') {
    if (!actor.faculte) throw new HttpError(403, 'Faculté non configurée.');
    query = query.where('faculte', '==', actor.faculte);
  }
  if (statut) query = query.where('statut', '==', statut);
  const snap = await query.get();
  return snap.docs
    .map((doc) => (withId<Justification>(doc.id, doc.data())))
    .sort((a, b) => (a.submittedAt < b.submittedAt ? 1 : -1));
}

export async function decideJustification(params: {
  id: string;
  actor: AuthUser;
  statut: Exclude<JustificationStatus, 'en_attente'>;
  motif: string;
}): Promise<Justification> {
  const { id, actor, statut, motif } = params;
  if (actor.role !== 'N1' || !actor.departement) {
    throw new HttpError(403, 'Seul le chef de département peut valider un justificatif.');
  }
  if (statut === 'refuse' && !motif.trim()) {
    throw new HttpError(422, 'Un motif est obligatoire en cas de refus.');
  }
  const ref = db.collection('justificatifs').doc(id);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpError(404, 'Justificatif introuvable.');
  const current = withId<Justification>(snap.id, snap.data());
  if (current.departement !== actor.departement) {
    throw new HttpError(403, 'Justificatif hors de votre département.');
  }
  if (current.statut !== 'en_attente') {
    throw new HttpError(409, 'Ce justificatif a déjà été traité.');
  }

  const now = new Date().toISOString();
  await ref.update({
    statut,
    motif: motif.trim(),
    validateurId: actor.uid,
    decidedAt: now,
  });
  const updated = { ...current, statut, motif: motif.trim(), validateurId: actor.uid, decidedAt: now };

  await notifyUser(current.etudiantId, {
    type: 'justificatif',
    titre: statut === 'accepte' ? 'Justificatif accepté' : 'Justificatif refusé',
    message:
      statut === 'accepte'
        ? `Votre justificatif pour ${current.moduleIntitule} a été accepté.`
        : `Votre justificatif pour ${current.moduleIntitule} a été refusé. Motif : ${motif}`,
    lien: '/mes-absences',
  });

  if (statut === 'refuse') {
    const presenceSnap = await db.collection('presences').doc(current.presenceId).get();
    const groupId = (presenceSnap.data()?.groupeId as string) || '';
    if (groupId) {
      await checkThresholdForStudent({
        studentId: current.etudiantId,
        studentName: current.etudiantNom,
        moduleId: current.moduleId,
        groupId,
        actor,
      });
    }
  }

  await writeAudit({
    actor,
    action: statut === 'accepte' ? 'JUSTIFICATIF_ACCEPTE' : 'JUSTIFICATIF_REFUSE',
    entite: 'justificatif',
    entiteId: id,
    metadata: { etudiantId: current.etudiantId, moduleId: current.moduleId, motif },
  });
  return updated;
}

export async function getJustification(id: string): Promise<Justification> {
  const snap = await db.collection('justificatifs').doc(id).get();
  if (!snap.exists) throw new HttpError(404, 'Justificatif introuvable.');
  return withId<Justification>(snap.id, snap.data());
}
