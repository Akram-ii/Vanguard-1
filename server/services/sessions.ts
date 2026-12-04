import { randomUUID } from 'node:crypto';
import type { AuthUser } from '../auth.js';
import type {
  Group,
  Module,
  RattrapageRequest,
  Room,
  Session,
  SessionType,
} from '../../shared/types.js';
import {
  mapGroup,
  mapModule,
  mapRoom,
  mapSession,
  supabase,
} from '../supabase.js';
import { canManageDepartment } from '../rbac.js';
import { HttpError, addDaysIso, minutesToTime, overlaps, toMinutes } from '../utils.js';
import { writeAudit } from './audit.js';
import { notifyN1Department, notifyUser } from './notifications.js';
import { getResilienceStatus } from './resilience.js';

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

export async function getSession(id: string): Promise<Session> {
  const { data, error } = await supabase
    .from('seances')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) throw new HttpError(500, error.message);
  if (!data) throw new HttpError(404, 'Séance introuvable.');
  return mapSession(data);
}

export async function getModule(id: string): Promise<Module> {
  const { data, error } = await supabase
    .from('modules')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) throw new HttpError(500, error.message);
  if (!data) throw new HttpError(404, 'Module introuvable.');
  return mapModule(data);
}

export async function getGroup(id: string): Promise<Group> {
  const { data, error } = await supabase
    .from('groupes')
    .select('*, groupe_etudiants(etudiant_id, etudiant_nom, ordre)')
    .eq('id', id)
    .maybeSingle();
  if (error) throw new HttpError(500, error.message);
  if (!data) throw new HttpError(404, 'Groupe introuvable.');
  const members = Array.isArray(data.groupe_etudiants)
    ? (data.groupe_etudiants as Record<string, unknown>[])
    : [];
  return mapGroup(data, members);
}

export async function getRoom(code: string): Promise<Room> {
  const { data, error } = await supabase
    .from('salles')
    .select('*')
    .eq('code', code)
    .maybeSingle();
  if (error) throw new HttpError(500, error.message);
  if (!data) throw new HttpError(404, 'Salle introuvable.');
  return mapRoom(data);
}

export async function checkRoomAvailability(
  code: string,
): Promise<{ room: Room; degraded: boolean }> {
  const room = await getRoom(code);
  const { r13Degraded } = getResilienceStatus();
  if (room.statut === 'maintenance') {
    throw new HttpError(409, `Salle ${room.code} indisponible : maintenance en cours (R13).`, {
      type: 'salle',
      room,
    });
  }
  return { room, degraded: r13Degraded };
}

export async function checkSessionConflicts(
  candidate: SessionInput,
  excludeId?: string,
): Promise<Conflict[]> {
  const { data, error } = await supabase
    .from('seances')
    .select('*')
    .eq('semestre', candidate.semestre)
    .eq('jour', candidate.jour)
    .in('statut', ['brouillon', 'publiee', 'rattrapage']);
  if (error) throw new HttpError(500, error.message);

  const conflicts: Conflict[] = [];
  for (const row of data || []) {
    const other = mapSession(row);
    if (other.id === excludeId) continue;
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

export interface SlotSuggestion {
  jour: string;
  creneau: { debut: string; fin: string };
}

const SUGGESTION_DAYS = 14;
const SUGGESTION_DAY_START = 8 * 60;
const SUGGESTION_DAY_END = 19 * 60;
const SUGGESTION_STEP = 30;

/**
 * Finds conflict-free slots for the same module/teacher/group/room by shifting
 * the time on the candidate day and the following two weeks.
 * Uses exactly the same rules as checkSessionConflicts (teacher, room, group).
 */
export async function suggestConflictFreeSlots(
  candidate: SessionInput,
  excludeId?: string,
  limit = 4,
): Promise<SlotSuggestion[]> {
  const firstDay = candidate.jour;
  const lastDay = addDaysIso(firstDay, SUGGESTION_DAYS);
  const { data, error } = await supabase
    .from('seances')
    .select('*')
    .eq('semestre', candidate.semestre)
    .gte('jour', firstDay)
    .lte('jour', lastDay)
    .in('statut', ['brouillon', 'publiee', 'rattrapage']);
  if (error) throw new HttpError(500, error.message);

  const booked = (data || [])
    .map((row) => mapSession(row))
    .filter((session) => session.id !== excludeId);

  const duration = Math.max(
    SUGGESTION_STEP,
    toMinutes(candidate.creneau.fin) - toMinutes(candidate.creneau.debut),
  );
  const stepCount = Math.ceil(duration / SUGGESTION_STEP) * SUGGESTION_STEP;
  const suggestions: SlotSuggestion[] = [];

  for (let offset = 0; offset <= SUGGESTION_DAYS && suggestions.length < limit; offset += 1) {
    const jour = addDaysIso(firstDay, offset);
    const sameDay = booked.filter((session) => session.jour === jour);
    let dayCount = 0;
    let start = SUGGESTION_DAY_START;
    // Two non-overlapping options per day, then move to the next day.
    while (
      start + duration <= SUGGESTION_DAY_END &&
      dayCount < 2 &&
      suggestions.length < limit
    ) {
      const creneau = { debut: minutesToTime(start), fin: minutesToTime(start + duration) };
      const busy = sameDay.some(
        (session) =>
          overlaps(creneau, session.creneau) &&
          (session.enseignantId === candidate.enseignantId ||
            session.salleCode === candidate.salleCode ||
            session.groupeId === candidate.groupeId),
      );
      if (busy) {
        start += SUGGESTION_STEP;
        continue;
      }
      suggestions.push({ jour, creneau });
      dayCount += 1;
      start += stepCount;
    }
  }

  return suggestions;
}

async function getTeacher(teacherId: string) {
  const { data, error } = await supabase
    .from('users')
    .select('id, nom, profil, departement')
    .eq('id', teacherId)
    .maybeSingle();
  if (error) throw new HttpError(500, error.message);
  if (!data) throw new HttpError(404, 'Enseignant introuvable.');
  return data as { id: string; nom: string; profil: string; departement: string };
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

  const [module, group, teacher, roomCheck] = await Promise.all([
    getModule(input.moduleId),
    getGroup(input.groupeId),
    getTeacher(input.enseignantId),
    checkRoomAvailability(input.salleCode),
  ]);
  const room = roomCheck.room;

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
    const suggestions = await suggestConflictFreeSlots(input);
    throw new HttpError(409, 'Créneau en conflit.', { conflicts, suggestions });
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
  const { error } = await supabase.from('seances').insert({
    id: session.id,
    module_id: session.moduleId,
    type: session.type,
    groupe_id: session.groupeId,
    enseignant_id: session.enseignantId,
    salle_code: session.salleCode,
    jour: session.jour,
    heure_debut: session.creneau.debut,
    heure_fin: session.creneau.fin,
    semestre: session.semestre,
    statut: session.statut,
    departement: session.departement,
    faculte: session.faculte,
    module_intitule: session.moduleIntitule,
    groupe_libelle: session.groupeLibelle,
    enseignant_nom: session.enseignantNom,
    salle_libelle: session.salleLibelle,
    created_at: session.createdAt,
  });
  if (error) throw new HttpError(500, error.message);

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

  const [module, group, teacher, roomCheck] = await Promise.all([
    getModule(input.moduleId),
    getGroup(input.groupeId),
    getTeacher(input.enseignantId),
    checkRoomAvailability(input.salleCode),
  ]);
  const room = roomCheck.room;
  if (module.departement !== actor.departement || group.departement !== actor.departement) {
    throw new HttpError(403, 'Module ou groupe hors de votre département.');
  }
  if (teacher.profil !== 'A2' || teacher.departement !== actor.departement) {
    throw new HttpError(422, 'Enseignant hors de votre département.');
  }

  const conflicts = await checkSessionConflicts(input, id);
  if (conflicts.length) throw new HttpError(409, 'Créneau en conflit.', { conflicts });

  const patch = {
    module_id: module.id,
    type: input.type,
    groupe_id: group.id,
    enseignant_id: input.enseignantId,
    salle_code: room.code,
    jour: input.jour,
    heure_debut: input.creneau.debut,
    heure_fin: input.creneau.fin,
    semestre: input.semestre,
    departement: module.departement,
    faculte: module.faculte,
    module_intitule: module.intitule,
    groupe_libelle: group.libelle,
    enseignant_nom: teacher.nom || 'Enseignant',
    salle_libelle: `${room.code} — ${room.batiment}`,
  };
  const { data, error } = await supabase
    .from('seances')
    .update(patch)
    .eq('id', id)
    .eq('statut', 'brouillon')
    .select('*')
    .single();
  if (error) throw new HttpError(500, error.message);

  await writeAudit({
    actor,
    action: 'SEANCE_MODIFIEE',
    entite: 'seance',
    entiteId: id,
    metadata: { moduleId: module.id, jour: input.jour },
  });
  return mapSession(data);
}

export async function publishTimetable(
  actor: AuthUser,
  semestre: string,
): Promise<{ published: number }> {
  if (actor.role !== 'N1' || !actor.departement) {
    throw new HttpError(403, 'Seul le chef de département peut publier l’EDT.');
  }

  const { data: draftRows, error } = await supabase
    .from('seances')
    .select('*')
    .eq('departement', actor.departement)
    .eq('semestre', semestre)
    .eq('statut', 'brouillon')
    .is('replaces_seance_id', null);
  if (error) throw new HttpError(500, error.message);

  const drafts = (draftRows || []).map(mapSession);
  if (!drafts.length) {
    throw new HttpError(400, 'Aucune séance en brouillon à publier.');
  }

  for (const session of drafts) {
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
  const { error: updateError } = await supabase
    .from('seances')
    .update({ statut: 'publiee', published_at: now })
    .in(
      'id',
      drafts.map((s) => s.id),
    );
  if (updateError) throw new HttpError(500, updateError.message);

  for (const session of drafts) {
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
    metadata: { published: drafts.length },
  });

  return { published: drafts.length };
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

export async function proposeRattrapage(params: {
  originalSessionId: string;
  jour: string;
  creneau: { debut: string; fin: string };
  salleCode: string;
  motif: string;
  actor: AuthUser;
}): Promise<RattrapageRequest> {
  const { originalSessionId, jour, creneau, salleCode, motif, actor } = params;
  const original = await getSession(originalSessionId);

  const isTeacherOwner = actor.role === 'A2' && actor.uid === original.enseignantId;
  const isN1Dept = actor.role === 'N1' && actor.departement === original.departement;
  if (!isTeacherOwner && !isN1Dept) {
    throw new HttpError(403, 'Seul l’enseignant titulaire ou le chef de département peut proposer un rattrapage.');
  }
  if (original.statut === 'brouillon' || original.statut === 'annulee') {
    throw new HttpError(409, 'Le rattrapage doit porter sur une séance publiée.');
  }
  if (creneau.debut >= creneau.fin) {
    throw new HttpError(422, 'Le créneau proposé est invalide.');
  }

  const roomCheck = await checkRoomAvailability(salleCode);
  const candidate: SessionInput = {
    moduleId: original.moduleId,
    type: original.type,
    groupeId: original.groupeId,
    enseignantId: original.enseignantId,
    salleCode: roomCheck.room.code,
    jour,
    creneau,
    semestre: original.semestre,
  };
  const conflicts = await checkSessionConflicts(candidate);
  if (conflicts.length) {
    throw new HttpError(409, 'Créneau de rattrapage en conflit.', { conflicts });
  }

  const id = `RATT-${randomUUID()}`;
  const createdAt = new Date().toISOString();
  const salleLibelle = `${roomCheck.room.code} — ${roomCheck.room.batiment}`;

  const { error } = await supabase.from('seances').insert({
    id,
    module_id: original.moduleId,
    type: original.type,
    groupe_id: original.groupeId,
    enseignant_id: original.enseignantId,
    salle_code: roomCheck.room.code,
    jour,
    heure_debut: creneau.debut,
    heure_fin: creneau.fin,
    semestre: original.semestre,
    statut: 'brouillon',
    departement: original.departement,
    faculte: original.faculte,
    module_intitule: original.moduleIntitule,
    groupe_libelle: original.groupeLibelle,
    enseignant_nom: original.enseignantNom,
    salle_libelle: salleLibelle,
    created_at: createdAt,
    replaces_seance_id: original.id,
  });
  if (error) throw new HttpError(500, error.message);

  await writeAudit({
    actor,
    action: 'RATTRAPAGE_PROPOSE',
    entite: 'rattrapage',
    entiteId: id,
    metadata: {
      originalSessionId: original.id,
      motif: motif.trim(),
      jour,
      creneau,
      salleCode: roomCheck.room.code,
      degradedR13: roomCheck.degraded,
    },
  });

  await notifyN1Department(original.departement, {
    type: 'systeme',
    titre: 'Demande de rattrapage / remplacement',
    message: `${original.enseignantNom} propose un rattrapage pour « ${original.moduleIntitule} » le ${jour} (${creneau.debut}–${creneau.fin}).`,
    lien: '/emploi-du-temps',
  });

  return {
    id,
    replacesSeanceId: original.id,
    moduleId: original.moduleId,
    moduleIntitule: original.moduleIntitule,
    type: original.type,
    groupeId: original.groupeId,
    groupeLibelle: original.groupeLibelle,
    enseignantId: original.enseignantId,
    enseignantNom: original.enseignantNom,
    salleCode: roomCheck.room.code,
    salleLibelle,
    jour,
    creneau,
    semestre: original.semestre,
    departement: original.departement,
    faculte: original.faculte,
    statut: 'en_attente',
    motif: motif.trim(),
    createdAt,
    degradedR13: roomCheck.degraded,
    originalSession: original,
  };
}

export async function listRattrapages(actor: AuthUser): Promise<RattrapageRequest[]> {
  let query = supabase
    .from('seances')
    .select('*')
    .not('replaces_seance_id', 'is', null)
    .order('created_at', { ascending: false });

  if (actor.role === 'A1') {
    const ids = actor.groupeIds || [];
    if (!ids.length) return [];
    query = query.in('groupe_id', ids).eq('statut', 'rattrapage');
  } else if (actor.role === 'A2') {
    query = query.eq('enseignant_id', actor.uid);
  } else if (actor.role === 'N1') {
    query = query.eq('departement', actor.departement || '');
  } else if (actor.role === 'N2') {
    query = query.eq('faculte', actor.faculte || '');
  }

  const { data: rows, error } = await query;
  if (error) throw new HttpError(500, error.message);
  const sessions = (rows || []).map(mapSession);
  if (!sessions.length) return [];

  const ids = sessions.map((s) => s.id);
  const origIds = [...new Set(sessions.map((s) => s.replacesSeanceId).filter(Boolean) as string[])];

  const [{ data: auditRows }, { data: origRows }] = await Promise.all([
    supabase
      .from('audit_logs')
      .select('*')
      .eq('entite', 'rattrapage')
      .in('entite_id', ids)
      .order('created_at', { ascending: true }),
    origIds.length
      ? supabase.from('seances').select('*').in('id', origIds)
      : Promise.resolve({ data: [] }),
  ]);

  const origById = new Map((origRows || []).map((r) => [String(r.id), mapSession(r)]));
  const auditById = new Map<
    string,
    { motif?: string; decisionMotif?: string; decidedAt?: string; degradedR13?: boolean }
  >();
  for (const row of auditRows || []) {
    const eid = String(row.entite_id);
    const entry = auditById.get(eid) || {};
    const meta = (row.metadata || {}) as Record<string, unknown>;
    if (row.action === 'RATTRAPAGE_PROPOSE') {
      entry.motif = String(meta.motif || '');
      entry.degradedR13 = Boolean(meta.degradedR13);
    } else if (row.action === 'RATTRAPAGE_CONFIRME' || row.action === 'RATTRAPAGE_REFUSE') {
      entry.decisionMotif = String(meta.motif || '');
      entry.decidedAt = String(row.created_at);
    }
    auditById.set(eid, entry);
  }

  return sessions.map((s) => {
    const meta = auditById.get(s.id) || {};
    const statut: RattrapageRequest['statut'] =
      s.statut === 'rattrapage'
        ? 'confirmee'
        : s.statut === 'annulee'
          ? 'refusee'
          : 'en_attente';
    return {
      id: s.id,
      replacesSeanceId: s.replacesSeanceId || '',
      moduleId: s.moduleId,
      moduleIntitule: s.moduleIntitule,
      type: s.type,
      groupeId: s.groupeId,
      groupeLibelle: s.groupeLibelle,
      enseignantId: s.enseignantId,
      enseignantNom: s.enseignantNom,
      salleCode: s.salleCode,
      salleLibelle: s.salleLibelle,
      jour: s.jour,
      creneau: s.creneau,
      semestre: s.semestre,
      departement: s.departement,
      faculte: s.faculte,
      statut,
      motif: meta.motif || 'Absence signalée / rattrapage proposé',
      decisionMotif: meta.decisionMotif,
      createdAt: s.createdAt,
      decidedAt: meta.decidedAt || s.publishedAt,
      degradedR13: meta.degradedR13,
      originalSession: s.replacesSeanceId ? origById.get(s.replacesSeanceId) || null : null,
    };
  });
}

export async function decideRattrapage(params: {
  id: string;
  decision: 'confirmee' | 'refusee';
  motif: string;
  actor: AuthUser;
}): Promise<RattrapageRequest> {
  const { id, decision, motif, actor } = params;
  const proposed = await getSession(id);
  if (!proposed.replacesSeanceId) {
    throw new HttpError(400, 'Cette séance n’est pas une demande de rattrapage.');
  }
  if (!canManageDepartment(actor, proposed.departement)) {
    throw new HttpError(403, 'Seul le chef de département peut valider ce rattrapage.');
  }
  if (proposed.statut !== 'brouillon') {
    throw new HttpError(409, 'Cette demande de rattrapage a déjà été traitée.');
  }

  const now = new Date().toISOString();
  if (decision === 'confirmee') {
    await checkRoomAvailability(proposed.salleCode);
    const conflicts = await checkSessionConflicts(
      {
        moduleId: proposed.moduleId,
        type: proposed.type,
        groupeId: proposed.groupeId,
        enseignantId: proposed.enseignantId,
        salleCode: proposed.salleCode,
        jour: proposed.jour,
        creneau: proposed.creneau,
        semestre: proposed.semestre,
      },
      proposed.id,
    );
    if (conflicts.length) {
      throw new HttpError(409, 'Confirmation bloquée : créneau en conflit.', { conflicts });
    }

    const { error: updError } = await supabase
      .from('seances')
      .update({ statut: 'rattrapage', published_at: now })
      .eq('id', proposed.id)
      .eq('statut', 'brouillon');
    if (updError) throw new HttpError(500, updError.message);

    // Mark original session as replaced/cancelled so rate calculations stay accurate.
    await supabase
      .from('seances')
      .update({ statut: 'annulee' })
      .eq('id', proposed.replacesSeanceId)
      .eq('statut', 'publiee');

    const group = await getGroup(proposed.groupeId);
    await Promise.all([
      ...group.etudiants.map((student) =>
        notifyUser(student.id, {
          type: 'edt_publie',
          titre: 'Séance de rattrapage confirmée',
          message: `Rattrapage « ${proposed.moduleIntitule} » programmé le ${proposed.jour} (${proposed.creneau.debut}–${proposed.creneau.fin}) en ${proposed.salleCode}.`,
          lien: '/emploi-du-temps',
        }),
      ),
      notifyUser(proposed.enseignantId, {
        type: 'edt_publie',
        titre: 'Rattrapage confirmé',
        message: `Votre rattrapage « ${proposed.moduleIntitule} » du ${proposed.jour} est confirmé et publié.`,
        lien: '/emploi-du-temps',
      }),
    ]);

    await writeAudit({
      actor,
      action: 'RATTRAPAGE_CONFIRME',
      entite: 'rattrapage',
      entiteId: proposed.id,
      metadata: {
        originalSessionId: proposed.replacesSeanceId,
        motif: motif.trim(),
      },
    });
  } else {
    const { error: updError } = await supabase
      .from('seances')
      .update({ statut: 'annulee' })
      .eq('id', proposed.id)
      .eq('statut', 'brouillon');
    if (updError) throw new HttpError(500, updError.message);

    await notifyUser(proposed.enseignantId, {
      type: 'systeme',
      titre: 'Rattrapage refusé',
      message: `Votre proposition de rattrapage pour « ${proposed.moduleIntitule} » a été refusée.${motif.trim() ? ` Motif : ${motif.trim()}` : ''}`,
      lien: '/emploi-du-temps',
    });

    await writeAudit({
      actor,
      action: 'RATTRAPAGE_REFUSE',
      entite: 'rattrapage',
      entiteId: proposed.id,
      metadata: {
        originalSessionId: proposed.replacesSeanceId,
        motif: motif.trim(),
      },
    });
  }

  const all = await listRattrapages(actor);
  const found = all.find((r) => r.id === proposed.id);
  if (!found) throw new HttpError(404, 'Rattrapage introuvable.');
  return found;
}
