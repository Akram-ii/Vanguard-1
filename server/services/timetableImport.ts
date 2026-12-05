import type { AuthUser } from '../auth.js';
import type { Session, SessionType } from '../../shared/types.js';
import { parseWeeklySessionId, sundayOfIso } from '../../shared/timetable.js';
import { fetchAllRows, mapSession, supabase } from '../supabase.js';
import { HttpError } from '../utils.js';
import { parseTimetableCsv, resolveRowDate } from '../csvTimetable.js';
import { createSession } from './sessions.js';
import { writeAudit } from './audit.js';

/** Résultat ligne par ligne d'un import (E-14) ou d'une reconduction (E-13). */
export interface TimetableImportLine {
  ligne: number;
  libelle: string;
  statut: 'creee' | 'conflit' | 'erreur';
  message: string;
  conflits: string[];
}

export interface TimetableImportReport {
  creees: number;
  conflits: number;
  erreurs: number;
  lignes: TimetableImportLine[];
}

function assertChief(actor: AuthUser): string {
  if (actor.role !== 'N1' || !actor.departement) throw new HttpError(403, 'Réservé au chef de département.');
  return actor.departement;
}

const norm = (v: string) => v.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

async function lookups(departement: string) {
  const [modules, groups, teachers, rooms] = await Promise.all([
    supabase.from('modules').select('id, intitule').eq('departement', departement),
    supabase.from('groupes').select('id, libelle').eq('departement', departement),
    supabase.from('users').select('id, nom').eq('profil', 'A2'),
    supabase.from('salles').select('code'),
  ]);
  for (const r of [modules, groups, teachers, rooms]) if (r.error) throw new HttpError(500, r.error.message);
  const index = (rows: Record<string, unknown>[], idKey: string, labelKey?: string) => {
    const map = new Map<string, string>();
    for (const row of rows) {
      const id = String(row[idKey]);
      map.set(norm(id), id);
      if (labelKey && row[labelKey]) map.set(norm(String(row[labelKey])), id);
    }
    return map;
  };
  return {
    module: index(modules.data || [], 'id', 'intitule'),
    groupe: index(groups.data || [], 'id', 'libelle'),
    enseignant: index(teachers.data || [], 'id', 'nom'),
    salle: index(rooms.data || [], 'code'),
  };
}

function conflictMessages(error: unknown): string[] {
  const details = error instanceof HttpError ? (error.details as { conflicts?: { message?: string }[] } | undefined) : undefined;
  return (details?.conflicts || []).map((c) => String(c.message || '')).filter(Boolean);
}

async function tryCreate(
  actor: AuthUser,
  line: { ligne: number; libelle: string },
  input: Parameters<typeof createSession>[0],
): Promise<TimetableImportLine> {
  try {
    await createSession(input, actor);
    return { ...line, statut: 'creee', message: 'Séance créée en brouillon.', conflits: [] };
  } catch (error) {
    const conflits = conflictMessages(error);
    return {
      ...line,
      statut: error instanceof HttpError && error.status === 409 ? 'conflit' : 'erreur',
      message: error instanceof Error ? error.message : 'Création impossible.',
      conflits,
    };
  }
}

function summarize(lignes: TimetableImportLine[]): TimetableImportReport {
  return {
    creees: lignes.filter((l) => l.statut === 'creee').length,
    conflits: lignes.filter((l) => l.statut === 'conflit').length,
    erreurs: lignes.filter((l) => l.statut === 'erreur').length,
    lignes,
  };
}

/** E-14 : import d'un EDT existant ; chaque ligne passe par les contrôles de saisie (RG-04 à RG-08, R13). */
export async function importTimetableCsv(
  actor: AuthUser,
  params: { csv: string; semestre: string; weekStart: string; semaines: number },
): Promise<TimetableImportReport> {
  const departement = assertChief(actor);
  const { rows, errors } = parseTimetableCsv(params.csv);
  if (!rows.length && errors.length === 1 && errors[0].message.startsWith('Colonnes')) throw new HttpError(422, errors[0].message);
  const maps = await lookups(departement);
  const weekStart = sundayOfIso(params.weekStart);
  const lignes: TimetableImportLine[] = errors.map((e) => ({ ligne: e.ligne, libelle: '', statut: 'erreur', message: e.message, conflits: [] }));
  for (const row of rows) {
    const libelle = `${row.module} ${row.type} — ${row.groupe} — ${row.jour} ${row.debut}`;
    const moduleId = maps.module.get(norm(row.module));
    const groupeId = maps.groupe.get(norm(row.groupe));
    const enseignantId = maps.enseignant.get(norm(row.enseignant));
    const salleCode = maps.salle.get(norm(row.salle));
    const date = resolveRowDate(row.jour, weekStart);
    const unknown = [
      !moduleId && `module « ${row.module} »`,
      !groupeId && `groupe « ${row.groupe} »`,
      !enseignantId && `enseignant « ${row.enseignant} »`,
      !salleCode && `salle « ${row.salle} »`,
      !date && `jour « ${row.jour} »`,
    ].filter(Boolean);
    if (unknown.length || !date) {
      lignes.push({ ligne: row.ligne, libelle, statut: 'erreur', message: `Introuvable : ${unknown.join(', ')}.`, conflits: [] });
      continue;
    }
    const weekly = row.recurrence ? row.recurrence.startsWith('hebdo') : date.weekly;
    lignes.push(
      await tryCreate(actor, { ligne: row.ligne, libelle }, {
        moduleId: moduleId!,
        type: row.type as SessionType,
        groupeId: groupeId!,
        enseignantId: enseignantId!,
        salleCode: salleCode!,
        jour: date.jour,
        creneau: { debut: row.debut, fin: row.fin },
        semestre: params.semestre,
        recurrence: weekly ? 'hebdomadaire' : 'ponctuelle',
        weeks: row.semaines || params.semaines,
      }),
    );
  }
  lignes.sort((a, b) => a.ligne - b.ligne);
  const report = summarize(lignes);
  await writeAudit({
    actor,
    action: 'EDT_IMPORT_CSV',
    entite: 'semestre',
    entiteId: `${departement}_${params.semestre}`,
    metadata: { creees: report.creees, conflits: report.conflits, erreurs: report.erreurs },
  });
  return report;
}

/** Semestres présents dans l'EDT du département (sources possibles d'une reconduction). */
export async function listTimetableSemesters(actor: AuthUser): Promise<string[]> {
  const departement = assertChief(actor);
  const rows = await fetchAllRows((from, to) =>
    supabase.from('seances').select('semestre').eq('departement', departement).order('id').range(from, to),
  );
  return [...new Set(rows.map((r) => String((r as Record<string, unknown>).semestre || '')).filter(Boolean))].sort();
}

/**
 * E-13 : reconduction. La semaine type du semestre source (une occurrence par série hebdomadaire)
 * est recopiée en brouillon sur le semestre cible, à partir de la semaine du `weekStart` ;
 * chaque séance repasse par tous les contrôles.
 */
export async function reconductTimetable(
  actor: AuthUser,
  params: { from: string; to: string; weekStart: string; semaines: number },
): Promise<TimetableImportReport> {
  const departement = assertChief(actor);
  if (params.from === params.to) throw new HttpError(422, 'Choisissez un semestre source différent du semestre cible.');
  const rows = await fetchAllRows((from, to) =>
    supabase
      .from('seances')
      .select('*')
      .eq('departement', departement)
      .eq('semestre', params.from)
      .in('statut', ['publiee', 'brouillon'])
      .order('id')
      .range(from, to),
  );
  const sessions = rows.map((r) => mapSession(r as Record<string, unknown>));
  // Une séance par série (la première) ; les séances ponctuelles ne sont pas reconduites.
  const firstOfSeries = new Map<string, Session>();
  for (const s of sessions) {
    const parsed = parseWeeklySessionId(s.id);
    if (!parsed) continue;
    const current = firstOfSeries.get(parsed.seriesId);
    if (!current || s.jour < current.jour) firstOfSeries.set(parsed.seriesId, s);
  }
  if (!firstOfSeries.size) throw new HttpError(404, `Aucune séance hebdomadaire à reconduire pour ${params.from}.`);
  const weekStart = sundayOfIso(params.weekStart);
  const templates = [...firstOfSeries.values()].sort((a, b) => (a.jour + a.creneau.debut).localeCompare(b.jour + b.creneau.debut));
  const lignes: TimetableImportLine[] = [];
  let ligne = 0;
  for (const s of templates) {
    ligne += 1;
    const weekday = new Date(`${s.jour}T12:00:00Z`).getUTCDay();
    const target = new Date(`${weekStart}T12:00:00Z`);
    target.setUTCDate(target.getUTCDate() + weekday);
    const libelle = `${s.moduleIntitule} ${s.type} — ${s.groupeLibelle || s.groupeId} — ${s.enseignantNom} — salle ${s.salleCode}`;
    lignes.push(
      await tryCreate(actor, { ligne, libelle }, {
        moduleId: s.moduleId,
        type: s.type,
        groupeId: s.groupeId,
        enseignantId: s.enseignantId,
        salleCode: s.salleCode,
        jour: target.toISOString().slice(0, 10),
        creneau: s.creneau,
        semestre: params.to,
        recurrence: 'hebdomadaire',
        weeks: params.semaines,
      }),
    );
  }
  const report = summarize(lignes);
  await writeAudit({
    actor,
    action: 'EDT_RECONDUIT',
    entite: 'semestre',
    entiteId: `${departement}_${params.to}`,
    metadata: { source: params.from, creees: report.creees, conflits: report.conflits, erreurs: report.erreurs },
  });
  return report;
}
