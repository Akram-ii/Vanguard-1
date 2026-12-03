import type { AuthUser } from '../auth.js';
import type {
  AbsenceDashboard,
  Justification,
  Module,
  Presence,
  RateSummary,
  Session,
  StudentAbsenceView,
} from '../../shared/types.js';
import { db } from '../firebase.js';
import { sessionEnd, withId } from '../utils.js';
import { writeAudit } from './audit.js';
import { notifyN1Department, notifyUser } from './notifications.js';

async function getModule(moduleId: string): Promise<Module | null> {
  const snap = await db.collection('modules').doc(moduleId).get();
  if (!snap.exists) return null;
  return withId<Module>(snap.id, snap.data());
}

async function getGroupId(studentId: string, moduleId: string): Promise<string | null> {
  const snap = await db
    .collection('presences')
    .where('etudiantId', '==', studentId)
    .where('moduleId', '==', moduleId)
    .limit(1)
    .get();
  if (!snap.empty) return (snap.docs[0].data() as Presence).groupeId || null;
  return null;
}

export async function computeRateSummary(
  studentId: string,
  moduleId: string,
  groupId?: string,
): Promise<RateSummary | null> {
  const module = await getModule(moduleId);
  if (!module) return null;
  const resolvedGroup = groupId || (await getGroupId(studentId, moduleId));
  if (!resolvedGroup) {
    return {
      moduleId,
      moduleIntitule: module.intitule,
      seuil: module.seuilAbsence,
      seancesTenues: 0,
      absences: 0,
      absencesJustifiees: 0,
      absencesInjustifiees: 0,
      taux: 0,
      tauxInjustifie: 0,
      alerte: false,
    };
  }

  const [sessionsSnap, presencesSnap, justificationsSnap] = await Promise.all([
    db
      .collection('seances')
      .where('moduleId', '==', moduleId)
      .where('groupeId', '==', resolvedGroup)
      .get(),
    db
      .collection('presences')
      .where('etudiantId', '==', studentId)
      .where('moduleId', '==', moduleId)
      .get(),
    db
      .collection('justificatifs')
      .where('etudiantId', '==', studentId)
      .where('moduleId', '==', moduleId)
      .get(),
  ]);

  const now = new Date();
  const held = new Set(
    sessionsSnap.docs
      .map((doc) => (withId<Session>(doc.id, doc.data())))
      .filter(
        (session) =>
          (session.statut === 'publiee' || session.statut === 'rattrapage') &&
          (sessionEnd(session) <= now || Boolean(session.appelClosAt)),
      )
      .map((session) => session.id),
  );

  const acceptedByPresence = new Set(
    justificationsSnap.docs
      .map((doc) => (withId<Justification>(doc.id, doc.data())))
      .filter((j) => j.statut === 'accepte')
      .map((j) => j.presenceId),
  );

  let absences = 0;
  let absencesJustifiees = 0;
  for (const doc of presencesSnap.docs) {
    const presence = withId<Presence>(doc.id, doc.data());
    if (!held.has(presence.seanceId) || presence.statut !== 'absent') continue;
    absences += 1;
    if (acceptedByPresence.has(presence.id)) absencesJustifiees += 1;
  }

  const seancesTenues = held.size;
  const absencesInjustifiees = absences - absencesJustifiees;
  const taux = seancesTenues ? absences / seancesTenues : 0;
  const tauxInjustifie = seancesTenues ? absencesInjustifiees / seancesTenues : 0;

  return {
    moduleId,
    moduleIntitule: module.intitule,
    seuil: module.seuilAbsence,
    seancesTenues,
    absences,
    absencesJustifiees,
    absencesInjustifiees,
    taux,
    tauxInjustifie,
    alerte: seancesTenues > 0 && tauxInjustifie >= module.seuilAbsence,
  };
}

export async function checkThresholdForStudent(params: {
  studentId: string;
  studentName: string;
  moduleId: string;
  groupId: string;
  actor?: AuthUser;
}): Promise<RateSummary | null> {
  const { studentId, studentName, moduleId, groupId, actor } = params;
  const summary = await computeRateSummary(studentId, moduleId, groupId);
  if (!summary || !summary.alerte) return summary;

  const module = await getModule(moduleId);
  if (!module) return summary;

  const notificationId = `seuil_${moduleId}`;
  const studentNotification = await db
    .collection('users')
    .doc(studentId)
    .collection('notifications')
    .doc(notificationId)
    .get();
  if (studentNotification.exists) return summary;

  const percent = Math.round(summary.tauxInjustifie * 100);
  const threshold = Math.round(summary.seuil * 100);
  await notifyUser(
    studentId,
    {
      type: 'seuil',
      titre: 'Seuil d’absentéisme dépassé',
      message: `Vous avez ${percent} % d’absences injustifiées en ${summary.moduleIntitule} (seuil ${threshold} %).`,
      lien: '/mes-absences',
    },
    notificationId,
  );

  await notifyN1Department(
    module.departement,
    {
      type: 'seuil',
      titre: 'Alerte absentéisme',
      message: `${studentName} dépasse le seuil de ${threshold} % en ${summary.moduleIntitule} (${percent} %).`,
      lien: '/justificatifs',
    },
    `seuil_${studentId}_${moduleId}`,
  );

  if (actor) {
    await writeAudit({
      actor,
      action: 'SEUIL_ABSENCE_DEPASSE',
      entite: 'etudiant',
      entiteId: studentId,
      metadata: { moduleId, taux: summary.tauxInjustifie, seuil: summary.seuil },
    });
  }
  return summary;
}

export async function getStudentAbsenceDashboard(
  studentId: string,
  moduleIds: string[],
  groupIds: string[],
): Promise<AbsenceDashboard> {
  const summaries: RateSummary[] = [];
  for (const moduleId of moduleIds) {
    const summary = await computeRateSummary(studentId, moduleId, groupIds[0]);
    if (summary) summaries.push(summary);
  }

  const [presencesSnap, justificationsSnap] = await Promise.all([
    db.collection('presences').where('etudiantId', '==', studentId).get(),
    db.collection('justificatifs').where('etudiantId', '==', studentId).get(),
  ]);

  const justifications = justificationsSnap.docs
    .map((doc) => (withId<Justification>(doc.id, doc.data())))
    .sort((a, b) => (a.submittedAt < b.submittedAt ? 1 : -1));

  const byPresence = new Map<string, Justification>();
  for (const justification of justifications) {
    if (!byPresence.has(justification.presenceId)) {
      byPresence.set(justification.presenceId, justification);
    }
  }

  const absences = presencesSnap.docs
    .map((doc) => (withId<Presence>(doc.id, doc.data())))
    .filter((presence) => presence.statut === 'absent');

  const sessionIds = [...new Set(absences.map((presence) => presence.seanceId))];
  const sessionDocs = await Promise.all(
    sessionIds.map((id) => db.collection('seances').doc(id).get()),
  );
  const sessions = new Map<string, Session>();
  for (const doc of sessionDocs) {
    if (doc.exists) sessions.set(doc.id, withId<Session>(doc.id, doc.data()));
  }

  const views: StudentAbsenceView[] = absences
    .map((presence) => ({
      presence,
      session: sessions.get(presence.seanceId) || null,
      justification: byPresence.get(presence.id) || null,
    }))
    .sort((a, b) => {
      const da = a.session?.jour || '';
      const db = b.session?.jour || '';
      return da < db ? 1 : -1;
    });

  return { summaries, absences: views };
}
