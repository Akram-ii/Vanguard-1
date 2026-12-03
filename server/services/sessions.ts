import { randomUUID } from 'node:crypto';
import type { AuthUser } from '../auth.js';
import type { Group, Module, Room, Session, SessionType } from '../../shared/types.js';
import { db } from '../firebase.js';
import { canManageDepartment } from '../rbac.js';
import { HttpError, overlaps, withId } from '../utils.js';
import { writeAudit } from './audit.js';
import { notifyN1Department, notifyUser } from './notifications.js';

export interface SessionInput {
  moduleId: string;
  type: SessionType;
  groupeId: string;
  enseignantId: string;
  salleCode: string;
  jour: string;
  creneau: { debut: string; fin: string };
  semestre: string;
}

export interface Conflict {
  type: 'enseignant' | 'salle' | 'groupe';
  message: string;
  seanceId: string;
  moduleIntitule?: string;
  salleCode?: string;
  creneau?: { debut: string; fin: string };
}

async function getDoc<T>(collection: string, id: string, label: string): Promise<T & { id: string }> {
  const snap = await db.collection(collection).doc(id).get();
  if (!snap.exists) throw new HttpError(404, `${label} introuvable.`);
  return withId<T>(snap.id, snap.data());
}

export async function getSession(id: string): Promise<Session> {
  return getDoc<Session>('seances', id, 'Séance');
}

export async function getModule(id: string): Promise<Module> {
  return getDoc<Module>('modules', id, 'Module');
}

export async function getGroup(id: string): Promise<Group> {
  return getDoc<Group>('groupes', id, 'Groupe');
}

export async function getRoom(code: string): Promise<Room> {
  return getDoc<Room>('salles', code, 'Salle');
}

export async function checkRoomAvailability(code: string): Promise<Room> {
  const room = await getRoom(code);
  if (room.statut === 'maintenance') {
    throw new HttpError(409, `Salle ${room.code} indisponible : maintenance en cours (R13).`, {
      type: 'salle',
      room,
    });
  }
  return room;
}

export async function checkSessionConflicts(
  candidate: SessionInput,
  excludeId?: string,
): Promise<Conflict[]> {
  const snap = await db
    .collection('seances')
    .where('semestre', '==', candidate.semestre)
    .where('jour', '==', candidate.jour)
    .where('statut', 'in', ['brouillon', 'publiee', 'rattrapage'])
    .get();

  const conflicts: Conflict[] = [];
  for (const doc of snap.docs) {
    if (doc.id === excludeId) continue;
    const other = withId<Session>(doc.id, doc.data());
    if (!overlaps(candidate.creneau, other.creneau)) continue;

    if (other.enseignantId === candidate.enseignantId) {
      conflicts.push({
        type: 'enseignant',
        message: `Conflit enseignant : ${other.enseignantNom} a déjà le module « ${other.moduleIntitule} » (${other.salleLibelle}, ${other.creneau.debut}–${other.creneau.fin}).`,
        seanceId: other.id,
        moduleIntitule: other.moduleIntitule,
        salleCode: other.salleCode,
        creneau: other.creneau,
      });
    }
    if (other.salleCode === candidate.salleCode) {
      conflicts.push({
        type: 'salle',
        message: `Conflit salle : ${other.salleLibelle} est déjà occupée par « ${other.moduleIntitule} » (${other.groupeLibelle}, ${other.creneau.debut}–${other.creneau.fin}).`,
        seanceId: other.id,
        moduleIntitule: other.moduleIntitule,
        salleCode: other.salleCode,
        creneau: other.creneau,
      });
    }
    if (other.groupeId === candidate.groupeId) {
      conflicts.push({
        type: 'groupe',
        message: `Conflit groupe : ${other.groupeLibelle} a déjà « ${other.moduleIntitule} » (${other.creneau.debut}–${other.creneau.fin}).`,
        seanceId: other.id,
        moduleIntitule: other.moduleIntitule,
        salleCode: other.salleCode,
        creneau: other.creneau,
      });
    }
  }
  return conflicts;
}

async function buildSession(
  input: SessionInput,
  actor: AuthUser,
  status: Session['statut'] = 'brouillon',
): Promise<Session> {
  if (!canManageDepartment(actor, undefined) && actor.role !== 'N1') {
    throw new HttpError(403, 'Seul le chef de département peut créer une séance.');
  }
  if (!actor.departement) throw new HttpError(403, 'Département non configuré.');

  if (input.creneau.debut >= input.creneau.fin) {
    throw new HttpError(422, 'Le créneau est invalide.');
  }

  const [module, group, teacherSnap, room] = await Promise.all([
    getModule(input.moduleId),
    getGroup(input.groupeId),
    db.collection('users').doc(input.enseignantId).get(),
    checkRoomAvailability(input.salleCode),
  ]);

  if (!teacherSnap.exists) throw new HttpError(404, 'Enseignant introuvable.');
  const teacher = teacherSnap.data() as { nom?: string; profil?: string; departement?: string };

  if (module.departement !== actor.departement) {
    throw new HttpError(403, 'Module hors de votre département.');
  }
  if (group.departement !== actor.departement) {
    throw new HttpError(403, 'Groupe hors de votre département.');
  }
  if (teacher.profil !== 'A2' || teacher.departement !== actor.departement) {
    throw new HttpError(422, 'Enseignant hors de votre département.');
  }

  const conflicts = await checkSessionConflicts(input);
  if (conflicts.length) {
    throw new HttpError(409, 'Créneau en conflit.', { conflicts });
  }

  return {
    id: `SEANCE-${randomUUID()}`,
    moduleId: module.id,
    type: input.type,
    groupeId: group.id,
    enseignantId: input.enseignantId,
    salleCode: room.code,
    jour: input.jour,
    creneau: input.creneau,
    semestre: input.semestre,
    statut: status,
    departement: module.departement,
    faculte: module.faculte,
    moduleIntitule: module.intitule,
    groupeLibelle: group.libelle,
    enseignantNom: teacher.nom || 'Enseignant',
    salleLibelle: `${room.code} — ${room.batiment}`,
    createdAt: new Date().toISOString(),
  };
}

export async function createSession(
  input: SessionInput,
  actor: AuthUser,
): Promise<Session> {
  const session = await buildSession(input, actor);
  await db.collection('seances').doc(session.id).set(session);
  await writeAudit({
    actor,
    action: 'SEANCE_CREEE',
    entite: 'seance',
    entiteId: session.id,
    metadata: { moduleId: session.moduleId, jour: session.jour, creneau: session.creneau },
  });
  return session;
}

export async function updateDraftSession(
  id: string,
  input: SessionInput,
  actor: AuthUser,
): Promise<Session> {
  const existing = await getSession(id);
  if (!canManageDepartment(actor, existing.departement)) {
    throw new HttpError(403, 'Séance hors de votre département.');
  }
  if (existing.statut !== 'brouillon') {
    throw new HttpError(409, 'EDT publié et verrouillé. Passez par un rattrapage ou un remplacement.');
  }

  if (input.creneau.debut >= input.creneau.fin) {
    throw new HttpError(422, 'Le créneau est invalide.');
  }

  const [module, group, teacherSnap, room] = await Promise.all([
    getModule(input.moduleId),
    getGroup(input.groupeId),
    db.collection('users').doc(input.enseignantId).get(),
    checkRoomAvailability(input.salleCode),
  ]);
  if (!teacherSnap.exists) throw new HttpError(404, 'Enseignant introuvable.');
  const teacher = teacherSnap.data() as { nom?: string; profil?: string; departement?: string };
  if (module.departement !== actor.departement || group.departement !== actor.departement) {
    throw new HttpError(403, 'Module ou groupe hors de votre département.');
  }
  if (teacher.profil !== 'A2' || teacher.departement !== actor.departement) {
    throw new HttpError(422, 'Enseignant hors de votre département.');
  }

  const conflicts = await checkSessionConflicts(input, id);
  if (conflicts.length) throw new HttpError(409, 'Créneau en conflit.', { conflicts });

  const updated: Partial<Session> = {
    moduleId: module.id,
    type: input.type,
    groupeId: group.id,
    enseignantId: input.enseignantId,
    salleCode: room.code,
    jour: input.jour,
    creneau: input.creneau,
    semestre: input.semestre,
    departement: module.departement,
    faculte: module.faculte,
    moduleIntitule: module.intitule,
    groupeLibelle: group.libelle,
    enseignantNom: teacher.nom || 'Enseignant',
    salleLibelle: `${room.code} — ${room.batiment}`,
  };
  await db.collection('seances').doc(id).update(updated);
  await writeAudit({
    actor,
    action: 'SEANCE_MODIFIEE',
    entite: 'seance',
    entiteId: id,
    metadata: { moduleId: module.id, jour: input.jour },
  });
  return { ...existing, ...updated } as Session;
}

export async function publishTimetable(
  actor: AuthUser,
  semestre: string,
): Promise<{ published: number }> {
  if (actor.role !== 'N1' || !actor.departement) {
    throw new HttpError(403, 'Seul le chef de département peut publier l’EDT.');
  }
  const drafts = await db
    .collection('seances')
    .where('departement', '==', actor.departement)
    .where('semestre', '==', semestre)
    .where('statut', '==', 'brouillon')
    .get();

  if (drafts.empty) {
    throw new HttpError(400, 'Aucune séance en brouillon à publier.');
  }

  for (const doc of drafts.docs) {
    const session = withId<Session>(doc.id, doc.data());
    const conflicts = await checkSessionConflicts(
      {
        moduleId: session.moduleId,
        type: session.type,
        groupeId: session.groupeId,
        enseignantId: session.enseignantId,
        salleCode: session.salleCode,
        jour: session.jour,
        creneau: session.creneau,
        semestre: session.semestre,
      },
      session.id,
    );
    if (conflicts.length) {
      throw new HttpError(409, `Publication bloquée : conflit sur la séance ${session.id}.`, {
        conflicts,
      });
    }
    const room = await getRoom(session.salleCode);
    if (room.statut === 'maintenance') {
      throw new HttpError(409, `Publication bloquée : ${room.code} est en maintenance.`);
    }
  }

  const now = new Date().toISOString();
  const batch = db.batch();
  for (const doc of drafts.docs) {
    batch.update(doc.ref, { statut: 'publiee', publishedAt: now });
  }
  await batch.commit();

  for (const doc of drafts.docs) {
    const session = withId<Session>(doc.id, doc.data());
    const group = await getGroup(session.groupeId);
    await Promise.all(
      group.etudiants.map((student) =>
        notifyUser(student.id, {
          type: 'edt_publie',
          titre: 'Emploi du temps publié',
          message: `Votre séance « ${session.moduleIntitule} » du ${session.jour} (${session.creneau.debut}) est publiée.`,
          lien: '/emploi-du-temps',
        }),
      ),
    );
    await notifyUser(session.enseignantId, {
      type: 'edt_publie',
      titre: 'Emploi du temps publié',
      message: `Votre séance « ${session.moduleIntitule} » du ${session.jour} est publiée.`,
      lien: '/emploi-du-temps',
    });
  }

  await writeAudit({
    actor,
    action: 'EDT_PUBLIE',
    entite: 'semestre',
    entiteId: `${actor.departement}_${semestre}`,
    metadata: { published: drafts.size },
  });

  return { published: drafts.size };
}

export async function notifyTeacherAbsence(sessionId: string, actor: AuthUser): Promise<void> {
  const session = await getSession(sessionId);
  if (actor.role !== 'A2' || actor.uid !== session.enseignantId) {
    throw new HttpError(403, 'Vous ne pouvez signaler que vos propres séances.');
  }
  await notifyN1Department(session.departement, {
    type: 'systeme',
    titre: 'Absence enseignant signalée',
    message: `${session.enseignantNom} signale une absence pour « ${session.moduleIntitule} » le ${session.jour}.`,
    lien: '/emploi-du-temps',
  });
}
