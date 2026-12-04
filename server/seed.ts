import type {
  Group,
  Module,
  Presence,
  Resource,
  ResourceVersion,
  Room,
  Session,
  StudentRef,
  UserProfile,
} from '../shared/types.js';
import { supabase } from './supabase.js';
import {
  JUSTIFICATIONS_BUCKET,
  RESOURCES_BUCKET,
  emptyBucket,
  ensureStorageBuckets,
  uploadObject,
} from './storage.js';

const SEMESTER = '2026-S1';
const DEMO_PASSWORD = 'Demo123!';
const DEPT_INFO = 'Département Informatique';
const DEPT_MATH = 'Département Mathématiques';
const DEPT_GENIE = 'Département d\'Ingénieurs';
const FACULTY = 'Faculté des Sciences';

function isoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

function hm(date: Date): string {
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

function sundayOf(date: Date): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setDate(copy.getDate() - copy.getDay());
  return copy;
}

function activeStudyWeekSunday(date: Date): Date {
  const sun = sundayOf(date);
  const day = date.getDay();
  return day === 5 || day === 6 ? addDays(sun, 7) : sun;
}

async function loadAuthUsersByEmail(): Promise<Map<string, string>> {
  const byEmail = new Map<string, string>();
  const { data, error } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (error) throw error;
  for (const user of data.users) {
    if (user.email) byEmail.set(user.email.toLowerCase(), user.id);
  }
  return byEmail;
}

async function ensureAuthUser(
  existingByEmail: Map<string, string>,
  email: string,
  displayName: string,
  claims: Record<string, unknown>,
): Promise<{ uid: string }> {
  const existingId = existingByEmail.get(email.toLowerCase());
  if (existingId) {
    const { data, error } = await supabase.auth.admin.updateUserById(existingId, {
      password: DEMO_PASSWORD,
      email_confirm: true,
      user_metadata: { display_name: displayName },
      app_metadata: claims,
    });
    if (error) throw error;
    return { uid: data.user.id };
  }

  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password: DEMO_PASSWORD,
    email_confirm: true,
    user_metadata: { display_name: displayName },
    app_metadata: claims,
  });
  if (error) throw error;
  existingByEmail.set(email.toLowerCase(), data.user.id);
  return { uid: data.user.id };
}

async function clearData(): Promise<void> {
  await ensureStorageBuckets();
  await Promise.all([
    emptyBucket(RESOURCES_BUCKET),
    emptyBucket(JUSTIFICATIONS_BUCKET),
  ]);
  const tables: { name: string; col: string }[] = [
    { name: 'audit_logs', col: 'id' },
    { name: 'justificatifs', col: 'id' },
    { name: 'presences', col: 'id' },
    { name: 'ressource_versions', col: 'resource_id' },
    { name: 'ressources', col: 'id' },
    { name: 'seances', col: 'id' },
    { name: 'notifications', col: 'id' },
    { name: 'groupe_etudiants', col: 'groupe_id' },
    { name: 'groupes', col: 'id' },
    { name: 'modules', col: 'id' },
    { name: 'salles', col: 'code' },
    { name: 'users', col: 'id' },
  ];
  for (const { name, col } of tables) {
    const { error } = await supabase.from(name).delete().not(col, 'is', null);
    if (error) throw new Error(`Suppression ${name} échouée : ${error.message}`);
  }
}

async function upsertInChunks<T extends object>(
  table: string,
  rows: T[],
  onConflict: string,
): Promise<void> {
  for (let i = 0; i < rows.length; i += 400) {
    const batch = rows.slice(i, i + 400) as Record<string, unknown>[];
    const { error } = await supabase.from(table).upsert(batch, { onConflict });
    if (error) throw new Error(`Upsert ${table} échoué : ${error.message}`);
  }
}

async function main(): Promise<void> {
  console.log(`Seed Supabase PostgreSQL/Auth sur ${process.env.SUPABASE_URL}…`);
  if (process.argv.includes('--reset')) {
    if (process.env.NODE_ENV === 'production' && process.env.ALLOW_PROD_SEED !== 'true') {
      console.error(
        'Refus de réinitialiser en production. ' +
          'Utilise ALLOW_PROD_SEED=true uniquement sur un projet dédié à la démo.',
      );
      process.exit(1);
    }
    console.log('Suppression des données de démo…');
    await clearData();
  }

  const existingUsers = await loadAuthUsersByEmail();

  const demoStudentA = await ensureAuthUser(existingUsers, 'etudiant.a@demo.local', 'Amine Benali', {
    role: 'A1',
    departement: DEPT_INFO,
    faculte: FACULTY,
    groupeIds: ['G1'],
    moduleIds: ['M1', 'M2', 'M3'],
  });
  const demoStudentB = await ensureAuthUser(existingUsers, 'etudiant.b@demo.local', 'Sara Khelifi', {
    role: 'A1',
    departement: DEPT_INFO,
    faculte: FACULTY,
    groupeIds: ['G1'],
    moduleIds: ['M1', 'M2', 'M3'],
  });
  const demoStudentOther = await ensureAuthUser(existingUsers, 'etudiant.autre@demo.local', 'Yacine Boudiaf', {
    role: 'A1',
    departement: DEPT_INFO,
    faculte: FACULTY,
    groupeIds: ['G2'],
    moduleIds: ['M2', 'M3', 'M5'],
  });
  const demoTeacher = await ensureAuthUser(existingUsers, 'enseignant@demo.local', 'Dr. Karim Haddad', {
    role: 'A2',
    departement: DEPT_INFO,
    faculte: FACULTY,
    moduleIds: ['M1', 'M2'],
  });
  const demoTeacher2 = await ensureAuthUser(existingUsers, 'enseignant2@demo.local', 'Dr. Leila Mansouri', {
    role: 'A2',
    departement: DEPT_INFO,
    faculte: FACULTY,
    moduleIds: ['M2', 'M3', 'M5'],
  });
  const demoN1 = await ensureAuthUser(existingUsers, 'n1@demo.local', 'Samir Boukhalfa', {
    role: 'N1',
    departement: DEPT_INFO,
    faculte: FACULTY,
  });
  const demoN2 = await ensureAuthUser(existingUsers, 'doyen@demo.local', 'Doyenne Amina Cherif', {
    role: 'N2',
    departement: DEPT_INFO,
    faculte: FACULTY,
  });
  const demoAts = await ensureAuthUser(existingUsers, 'ats@demo.local', 'Nadia ATS', {
    role: 'A3',
    departement: DEPT_INFO,
    faculte: FACULTY,
  });
  const demoN3 = await ensureAuthUser(existingUsers, 'rectorat@demo.local', 'Rectorat', {
    role: 'N3',
    departement: DEPT_INFO,
    faculte: FACULTY,
  });

  const studentA: StudentRef = { id: demoStudentA.uid, nom: 'Amine Benali' };
  const studentB: StudentRef = { id: demoStudentB.uid, nom: 'Sara Khelifi' };
  const studentOther: StudentRef = { id: demoStudentOther.uid, nom: 'Yacine Boudiaf' };

  const group1Students: StudentRef[] = [
    studentA,
    studentB,
    ...Array.from({ length: 28 }, (_, index) => ({
      id: `ETU-G1-${String(index + 3).padStart(2, '0')}`,
      nom: `Étudiant G1 ${index + 3}`,
    })),
  ];
  const group2Students: StudentRef[] = [
    studentOther,
    ...Array.from({ length: 29 }, (_, index) => ({
      id: `ETU-G2-${String(index + 2).padStart(2, '0')}`,
      nom: `Étudiant G2 ${index + 2}`,
    })),
  ];
  const group3Students: StudentRef[] = Array.from({ length: 30 }, (_, index) => ({
    id: `ETU-G3-${String(index + 1).padStart(2, '0')}`,
    nom: `Étudiant G3 ${index + 1}`,
  }));
  const group4Students: StudentRef[] = Array.from({ length: 28 }, (_, index) => ({
    id: `ETU-G4-${String(index + 1).padStart(2, '0')}`,
    nom: `Étudiant G4 ${index + 1}`,
  }));

  const groupEng1Students: StudentRef[] = Array.from({ length: 30 }, (_, index) => ({
    id: `ETU-ENG1-${String(index + 1).padStart(2, '0')}`,
    nom: `Étudiant Ingénieur G1 ${index + 1}`,
  }));
  const groupEng2Students: StudentRef[] = Array.from({ length: 30 }, (_, index) => ({
    id: `ETU-ENG2-${String(index + 1).padStart(2, '0')}`,
    nom: `Étudiant Ingénieur G2 ${index + 1}`,
  }));

  const groups: Group[] = [
    {
      id: 'G1',
      libelle: 'L3 Informatique — Sec. A · G1',
      specialite: 'Informatique',
      niveau: 'L3',
      section: 'A',
      etudiants: group1Students,
      departement: DEPT_INFO,
      faculte: FACULTY,
    },
    {
      id: 'G2',
      libelle: 'L3 Informatique — Sec. A · G2',
      specialite: 'Informatique',
      niveau: 'L3',
      section: 'A',
      etudiants: group2Students,
      departement: DEPT_INFO,
      faculte: FACULTY,
    },
    {
      id: 'G4',
      libelle: 'L3 Informatique — Sec. B · G1',
      specialite: 'Informatique',
      niveau: 'L3',
      section: 'B',
      etudiants: group4Students,
      departement: DEPT_INFO,
      faculte: FACULTY,
    },
    {
      id: 'G3',
      libelle: 'M1 Mathématiques — Sec. A · G1',
      specialite: 'Mathématiques',
      niveau: 'M1',
      section: 'A',
      etudiants: group3Students,
      departement: DEPT_MATH,
      faculte: FACULTY,
    },
    {
      id: 'ENG1',
      libelle: 'Ingénieurs — Sec. A · G1',
      specialite: 'Génie',
      niveau: 'Ingénieur',
      section: 'A',
      etudiants: groupEng1Students,
      departement: DEPT_GENIE,
      faculte: FACULTY,
    },
    {
      id: 'ENG2',
      libelle: 'Ingénieurs — Sec. A · G2',
      specialite: 'Génie',
      niveau: 'Ingénieur',
      section: 'A',
      etudiants: groupEng2Students,
      departement: DEPT_GENIE,
      faculte: FACULTY,
    },
  ];

  const modules: Module[] = [
    {
      id: 'M1',
      intitule: 'Algorithmique avancée',
      niveau: 'L3',
      volumes: { cm: 20, td: 20, tp: 10 },
      seuilAbsence: 0.3,
      departement: DEPT_INFO,
      faculte: FACULTY,
      specialite: 'Informatique',
    },
    {
      id: 'M2',
      intitule: 'Bases de données',
      niveau: 'L3',
      volumes: { cm: 18, td: 18, tp: 12 },
      seuilAbsence: 0.25,
      departement: DEPT_INFO,
      faculte: FACULTY,
      specialite: 'Informatique',
    },
    {
      id: 'M3',
      intitule: 'Réseaux',
      niveau: 'L3',
      volumes: { cm: 16, td: 16, tp: 16 },
      seuilAbsence: 0.25,
      departement: DEPT_INFO,
      faculte: FACULTY,
      specialite: 'Informatique',
    },
    {
      id: 'M4',
      intitule: 'Analyse fonctionnelle',
      niveau: 'M1',
      volumes: { cm: 24, td: 24, tp: 0 },
      seuilAbsence: 0.2,
      departement: DEPT_MATH,
      faculte: FACULTY,
      specialite: 'Mathématiques',
    },
    {
      id: 'M5',
      intitule: 'Probabilités',
      niveau: 'M1',
      volumes: { cm: 20, td: 20, tp: 0 },
      seuilAbsence: 0.2,
      departement: DEPT_MATH,
      faculte: FACULTY,
      specialite: 'Mathématiques',
    },
    {
      id: 'M6',
      intitule: 'Anglais scientifique',
      niveau: 'L3',
      volumes: { cm: 0, td: 30, tp: 0 },
      seuilAbsence: 0.2,
      departement: DEPT_INFO,
      faculte: FACULTY,
      specialite: 'Informatique',
    },
    {
      id: 'ENG-M1',
      intitule: 'Systèmes Distribués',
      niveau: 'Ingénieur',
      volumes: { cm: 24, td: 24, tp: 12 },
      seuilAbsence: 0.25,
      departement: DEPT_GENIE,
      faculte: FACULTY,
      specialite: 'Génie',
    },
    {
      id: 'ENG-M2',
      intitule: 'Architecture Logicielles',
      niveau: 'Ingénieur',
      volumes: { cm: 20, td: 20, tp: 10 },
      seuilAbsence: 0.25,
      departement: DEPT_GENIE,
      faculte: FACULTY,
      specialite: 'Génie',
    },
  ];

  const rooms: Room[] = [
    { code: 'A101', batiment: 'Bâtiment A', capacite: 40, equipements: ['Vidéoprojecteur'], statut: 'disponible' },
    { code: 'A102', batiment: 'Bâtiment A', capacite: 40, equipements: ['Vidéoprojecteur'], statut: 'disponible' },
    { code: 'B201', batiment: 'Bâtiment B', capacite: 35, equipements: ['Vidéoprojecteur', 'Tableau'], statut: 'disponible' },
    { code: 'B202', batiment: 'Bâtiment B', capacite: 35, equipements: ['Tableau'], statut: 'disponible' },
    { code: 'C301', batiment: 'Bâtiment C', capacite: 30, equipements: ['Tableau'], statut: 'disponible' },
    { code: 'C302', batiment: 'Bâtiment C', capacite: 30, equipements: ['Tableau'], statut: 'disponible' },
    { code: 'LAB-1', batiment: 'Bâtiment informatique', capacite: 30, equipements: ['Postes', 'Réseau'], statut: 'disponible' },
    { code: 'LAB-2', batiment: 'Bâtiment informatique', capacite: 30, equipements: ['Postes', 'Réseau'], statut: 'disponible' },
    { code: 'AMPHI-1', batiment: 'Bâtiment central', capacite: 120, equipements: ['Vidéoprojecteur', 'Sono'], statut: 'disponible' },
    { code: 'AMPHI-2', batiment: 'Bâtiment central', capacite: 100, equipements: ['Vidéoprojecteur', 'Sono'], statut: 'disponible' },
    { code: 'AMPHI-3', batiment: 'Bâtiment central', capacite: 80, equipements: ['Vidéoprojecteur'], statut: 'disponible' },
    { code: 'ENG-LAB-1', batiment: 'Bâtiment ingénierie', capacite: 30, equipements: ['Postes', 'Réseau', 'Logiciels CAO'], statut: 'disponible' },
    { code: 'ENG-LAB-2', batiment: 'Bâtiment ingénierie', capacite: 30, equipements: ['Postes', 'Réseau'], statut: 'disponible' },
    { code: 'D101', batiment: 'Bâtiment ingénierie', capacite: 40, equipements: ['Vidéoprojecteur', 'Tableau'], statut: 'disponible' },
    { code: 'D102', batiment: 'Bâtiment ingénierie', capacite: 40, equipements: ['Vidéoprojecteur', 'Tableau'], statut: 'disponible' },
    { code: 'MAINT-1', batiment: 'Bâtiment A', capacite: 30, equipements: [], statut: 'maintenance' },
  ];

  const teacherDocs: UserProfile[] = [
    { id: demoTeacher.uid, nom: 'Dr. Karim Haddad', profil: 'A2', departement: DEPT_INFO, faculte: FACULTY },
    { id: demoTeacher2.uid, nom: 'Dr. Leila Mansouri', profil: 'A2', departement: DEPT_INFO, faculte: FACULTY },
    { id: 'ENS-03', nom: 'Pr. Mourad Saidi', profil: 'A2', departement: DEPT_MATH, faculte: FACULTY },
    { id: 'ENS-04', nom: 'Dr. Hana Zerrouki', profil: 'A2', departement: DEPT_MATH, faculte: FACULTY },
    { id: 'ENS-05', nom: 'Mme Salima Kaci', profil: 'A2', departement: DEPT_INFO, faculte: FACULTY },
    { id: 'ENS-06', nom: 'M. Nabil Ait Ali', profil: 'A2', departement: DEPT_INFO, faculte: FACULTY },
    { id: 'ENS-07', nom: 'Dr. Farid Benkhelifa', profil: 'A2', departement: DEPT_INFO, faculte: FACULTY },
    { id: 'ENS-08', nom: 'Mme Inès Rahmani', profil: 'A2', departement: DEPT_MATH, faculte: FACULTY },
    { id: 'ENS-ENG1', nom: 'Dr. Tarek Boudjellal', profil: 'A2', departement: DEPT_GENIE, faculte: FACULTY },
    { id: 'ENS-ENG2', nom: 'Pr. Rym Meziane', profil: 'A2', departement: DEPT_GENIE, faculte: FACULTY },
  ];

  const userDocs: UserProfile[] = [
    { id: demoStudentA.uid, nom: 'Amine Benali', profil: 'A1', departement: DEPT_INFO, faculte: FACULTY },
    { id: demoStudentB.uid, nom: 'Sara Khelifi', profil: 'A1', departement: DEPT_INFO, faculte: FACULTY },
    { id: demoStudentOther.uid, nom: 'Yacine Boudiaf', profil: 'A1', departement: DEPT_INFO, faculte: FACULTY },
    { id: demoN1.uid, nom: 'Samir Boukhalfa', profil: 'N1', departement: DEPT_INFO, faculte: FACULTY },
    { id: demoN2.uid, nom: 'Doyenne Amina Cherif', profil: 'N2', departement: DEPT_INFO, faculte: FACULTY },
    { id: demoAts.uid, nom: 'Nadia ATS', profil: 'A3', departement: DEPT_INFO, faculte: FACULTY },
    { id: demoN3.uid, nom: 'Rectorat', profil: 'N3', departement: DEPT_INFO, faculte: FACULTY },
    ...teacherDocs,
  ];

  await upsertInChunks('users', userDocs, 'id');

  await upsertInChunks(
    'groupes',
    groups.map(({ etudiants: _etudiants, ...rest }) => rest),
    'id',
  );

  const memberRows = groups.flatMap((group) =>
    group.etudiants.map((student, index) => ({
      groupe_id: group.id,
      etudiant_id: student.id,
      etudiant_nom: student.nom,
      ordre: index,
    })),
  );
  await upsertInChunks('groupe_etudiants', memberRows, 'groupe_id,etudiant_id');

  await upsertInChunks(
    'modules',
    modules.map((m) => ({
      id: m.id,
      intitule: m.intitule,
      niveau: m.niveau,
      volume_cm: m.volumes.cm,
      volume_td: m.volumes.td,
      volume_tp: m.volumes.tp,
      seuil_absence: m.seuilAbsence,
      departement: m.departement,
      faculte: m.faculte,
      specialite: m.specialite,
    })),
    'id',
  );

  await upsertInChunks('salles', rooms, 'code');

  const today = new Date();
  const studySunday = activeStudyWeekSunday(today);
  const demoDay = today.getDay() <= 4 ? isoDate(today) : isoDate(studySunday);
  const now = new Date().toISOString();
  // Demo session is placed around the seed time so the QR window is immediately usable.
  const demoStart = new Date(Date.now() - 30 * 60_000);
  const demoEnd = new Date(Date.now() + 30 * 60_000);
  const demoDebut = hm(demoStart);
  const demoFin = hm(demoEnd);

  const baseSession = (
    id: string,
    module: Module,
    type: Session['type'],
    group: Group,
    teacherId: string,
    teacherName: string,
    roomCode: string,
    jour: string,
    debut: string,
    fin: string,
    statut: Session['statut'] = 'publiee',
    overrideGroupLabel?: string,
  ): Session => {
    const room = rooms.find((r) => r.code === roomCode)!;
    return {
      id,
      moduleId: module.id,
      type,
      groupeId: group.id,
      enseignantId: teacherId,
      salleCode: room.code,
      jour,
      creneau: { debut, fin },
      semestre: SEMESTER,
      statut,
      departement: module.departement,
      faculte: module.faculte,
      moduleIntitule: module.intitule,
      groupeLibelle: overrideGroupLabel || group.libelle,
      enseignantNom: teacherName,
      salleLibelle: `${room.code} — ${room.batiment}`,
      createdAt: now,
      publishedAt: statut === 'publiee' ? now : undefined,
    };
  };

  const weeklySeed = (
    seriesKey: string,
    module: Module,
    type: Session['type'],
    group: Group,
    teacherId: string,
    teacherName: string,
    roomCode: string,
    weekdayOffset: number,
    debut: string,
    fin: string,
    overrideGroupLabel?: string,
  ): Session[] =>
    Array.from({ length: 14 }, (_, weekIdx) =>
      baseSession(
        `SEANCE-W-${seriesKey}-${String(weekIdx).padStart(2, '0')}`,
        module,
        type,
        group,
        teacherId,
        teacherName,
        roomCode,
        isoDate(addDays(studySunday, weekdayOffset + weekIdx * 7)),
        debut,
        fin,
        'publiee',
        overrideGroupLabel,
      ),
    );

  const sessions: Session[] = [
    ...weeklySeed('L3A-M1-CM', modules[0], 'CM', groups[0], demoTeacher.uid, 'Dr. Karim Haddad', 'AMPHI-1', 0, '08:30', '10:00', 'L3 Informatique — Section A'),
    ...weeklySeed('L3A-M2-CM', modules[1], 'CM', groups[0], demoTeacher2.uid, 'Dr. Leila Mansouri', 'AMPHI-1', 1, '08:30', '10:00', 'L3 Informatique — Section A'),
    ...weeklySeed('L3A-G1-TD', modules[0], 'TD', groups[0], demoTeacher.uid, 'Dr. Karim Haddad', 'A101', 1, '10:15', '11:45'),
    ...weeklySeed('L3A-G2-TP', modules[1], 'TP', groups[1], demoTeacher2.uid, 'Dr. Leila Mansouri', 'LAB-1', 1, '10:15', '11:45'),
    ...weeklySeed('L3A-G2-TD', modules[2], 'TD', groups[1], demoTeacher2.uid, 'Dr. Leila Mansouri', 'B202', 2, '10:00', '11:30'),
    ...weeklySeed('L3B-M5-CM', modules[4], 'CM', groups[2], 'ENS-04', 'Dr. Hana Zerrouki', 'B201', 3, '14:00', '15:30', 'L3 Informatique — Section B'),
    ...weeklySeed('M1M-M4-CM', modules[3], 'CM', groups[3], 'ENS-03', 'Pr. Mourad Saidi', 'AMPHI-1', 0, '10:30', '12:00', 'M1 Mathématiques — Section A'),
    ...weeklySeed('M1M-M5-TD', modules[4], 'TD', groups[3], 'ENS-04', 'Dr. Hana Zerrouki', 'C301', 2, '08:30', '10:00'),
    // Ingénieurs S7 — Groupe 1 et Groupe 2 (EDT S7 2026-2027)
    ...weeklySeed('ENG-SD-CM', modules[6], 'CM', groups[4], 'ENS-ENG1', 'Dr. Tarek Boudjellal', 'AMPHI-2', 0, '08:30', '10:00', 'Ingénieurs — Section A'),
    ...weeklySeed('ENG-AL-CM', modules[7], 'CM', groups[4], 'ENS-ENG2', 'Pr. Rym Meziane', 'AMPHI-2', 1, '08:30', '10:00', 'Ingénieurs — Section A'),
    ...weeklySeed('ENG-G1-SD-TD', modules[6], 'TD', groups[4], 'ENS-ENG1', 'Dr. Tarek Boudjellal', 'D101', 1, '10:15', '11:45'),
    ...weeklySeed('ENG-G1-AL-TP', modules[7], 'TP', groups[4], 'ENS-ENG2', 'Pr. Rym Meziane', 'ENG-LAB-1', 2, '10:15', '11:45'),
    ...weeklySeed('ENG-G2-SD-TD', modules[6], 'TD', groups[5], 'ENS-ENG1', 'Dr. Tarek Boudjellal', 'D102', 2, '08:30', '10:00'),
    ...weeklySeed('ENG-G2-AL-TP', modules[7], 'TP', groups[5], 'ENS-ENG2', 'Pr. Rym Meziane', 'ENG-LAB-2', 3, '10:15', '11:45'),
    baseSession(
      'SEANCE-DEMO-M1',
      modules[0],
      'TD',
      groups[0],
      demoTeacher.uid,
      'Dr. Karim Haddad',
      'A101',
      demoDay,
      demoDebut,
      demoFin,
    ),
  ];

  for (let i = 1; i <= 15; i += 1) {
    const day = isoDate(addDays(studySunday, -7 * i));
    sessions.push(
      baseSession(
        `SEANCE-PASSEE-M1-${String(i).padStart(2, '0')}`,
        modules[0],
        'TD',
        groups[0],
        demoTeacher.uid,
        'Dr. Karim Haddad',
        'A101',
        day,
        '09:00',
        '10:30',
      ),
    );
  }

  await upsertInChunks(
    'seances',
    sessions.map((s) => ({
      id: s.id,
      module_id: s.moduleId,
      type: s.type,
      groupe_id: s.groupeId,
      enseignant_id: s.enseignantId,
      salle_code: s.salleCode,
      jour: s.jour,
      heure_debut: s.creneau.debut,
      heure_fin: s.creneau.fin,
      semestre: s.semestre,
      statut: s.statut,
      departement: s.departement,
      faculte: s.faculte,
      module_intitule: s.moduleIntitule,
      groupe_libelle: s.groupeLibelle,
      enseignant_nom: s.enseignantNom,
      salle_libelle: s.salleLibelle,
      created_at: s.createdAt,
      published_at: s.publishedAt || null,
    })),
    'id',
  );

  const pastSessions = sessions.filter((session) => session.id.startsWith('SEANCE-PASSEE-M1-'));
  const presences: Presence[] = [];
  pastSessions.forEach((session, sessionIndex) => {
    group1Students.forEach((student) => {
      // 5 absences / 15 séances = 33,3 %, au-dessus du seuil de 30 % du module M1.
      const absent = student.id === studentB.id && sessionIndex < 5;
      presences.push({
        id: `${session.id}_${student.id}`,
        seanceId: session.id,
        etudiantId: student.id,
        etudiantNom: student.nom,
        statut: absent ? 'absent' : 'present',
        mode: 'web',
        validation: 'validee',
        horodatage: new Date(`${session.jour}T10:35:00`).toISOString(),
        moduleId: session.moduleId,
        groupeId: session.groupeId,
        enseignantId: session.enseignantId,
        departement: session.departement,
        faculte: session.faculte,
      });
    });
  });

  await upsertInChunks(
    'presences',
    presences.map((p) => ({
      id: p.id,
      seance_id: p.seanceId,
      etudiant_id: p.etudiantId,
      etudiant_nom: p.etudiantNom,
      statut: p.statut,
      mode: p.mode,
      validation: p.validation || null,
      horodatage: p.horodatage,
      module_id: p.moduleId,
      groupe_id: p.groupeId,
      enseignant_id: p.enseignantId,
      departement: p.departement,
      faculte: p.faculte,
    })),
    'id',
  );

  const algoContent =
    'Support de cours — Algorithmique avancée\nComplexité, récurrence, structures de données.\n';
  const bddContent =
    'TD Bases de données — Groupe G1\nExercices de modélisation et de requêtes SQL.\n';
  const algoPath = 'resources/M1/support-algo.txt';
  const bddPath = 'resources/M2/td-bdd-g1.txt';

  await ensureStorageBuckets();
  await uploadObject(
    RESOURCES_BUCKET,
    algoPath,
    Buffer.from(algoContent, 'utf8'),
    'text/plain',
  );
  await uploadObject(
    RESOURCES_BUCKET,
    bddPath,
    Buffer.from(bddContent, 'utf8'),
    'text/plain',
  );
  const algoSize = Buffer.byteLength(algoContent, 'utf8');
  const bddSize = Buffer.byteLength(bddContent, 'utf8');

  const algoResource: Resource = {
    id: 'RESS-M1-BIB-1',
    moduleId: 'M1',
    intitule: 'Support de cours — Algorithmique',
    type: 'bibliographie',
    version: 1,
    fichier: algoPath,
    fichierNom: 'support-algo.txt',
    mime: 'text/plain',
    taille: algoSize,
    auteurId: demoTeacher.uid,
    auteurNom: 'Dr. Karim Haddad',
    date: now,
    audienceGroupeId: null,
    departement: DEPT_INFO,
    faculte: FACULTY,
    moduleIntitule: modules[0].intitule,
    currentVersion: 1,
    telechargements: 0,
  };
  const bddResource: Resource = {
    id: 'RESS-M2-TD-G1',
    moduleId: 'M2',
    intitule: 'TD Bases de données — G1',
    type: 'td',
    version: 1,
    fichier: bddPath,
    fichierNom: 'td-bdd-g1.txt',
    mime: 'text/plain',
    taille: bddSize,
    auteurId: demoTeacher2.uid,
    auteurNom: 'Dr. Leila Mansouri',
    date: now,
    audienceGroupeId: 'G1',
    departement: DEPT_INFO,
    faculte: FACULTY,
    moduleIntitule: modules[1].intitule,
    currentVersion: 1,
    telechargements: 0,
  };

  await upsertInChunks(
    'ressources',
    [algoResource, bddResource].map((r) => ({
      id: r.id,
      module_id: r.moduleId,
      intitule: r.intitule,
      type: r.type,
      version: r.version,
      current_version: r.currentVersion,
      fichier: r.fichier,
      fichier_nom: r.fichierNom,
      mime: r.mime,
      taille: r.taille,
      auteur_id: r.auteurId,
      auteur_nom: r.auteurNom,
      date: r.date,
      audience_groupe_id: r.audienceGroupeId,
      departement: r.departement,
      faculte: r.faculte,
      module_intitule: r.moduleIntitule,
      telechargements: r.telechargements,
    })),
    'id',
  );

  const versions: { resourceId: string; data: ResourceVersion }[] = [
    {
      resourceId: algoResource.id,
      data: {
        id: 'v1',
        version: 1,
        fichier: algoResource.fichier,
        fichierNom: algoResource.fichierNom,
        mime: algoResource.mime,
        taille: algoResource.taille,
        auteurId: algoResource.auteurId,
        auteurNom: algoResource.auteurNom,
        date: now,
        commentaire: 'Version initiale',
      },
    },
    {
      resourceId: bddResource.id,
      data: {
        id: 'v1',
        version: 1,
        fichier: bddResource.fichier,
        fichierNom: bddResource.fichierNom,
        mime: bddResource.mime,
        taille: bddResource.taille,
        auteurId: bddResource.auteurId,
        auteurNom: bddResource.auteurNom,
        date: now,
        commentaire: 'Version initiale',
      },
    },
  ];
  await upsertInChunks(
    'ressource_versions',
    versions.map(({ resourceId, data }) => ({
      id: data.id,
      resource_id: resourceId,
      version: data.version,
      fichier: data.fichier,
      fichier_nom: data.fichierNom,
      mime: data.mime,
      taille: data.taille,
      auteur_id: data.auteurId,
      auteur_nom: data.auteurNom,
      date: data.date,
      commentaire: data.commentaire || null,
    })),
    'resource_id,id',
  );

  const notificationRows = userDocs.map((user) => ({
    id: `${user.id}_bienvenue`,
    user_id: user.id,
    dedup_key: 'bienvenue',
    type: 'systeme',
    titre: 'Bienvenue sur R2 Pédagogie',
    message: 'Votre espace pédagogique est prêt. Consultez votre emploi du temps et vos ressources.',
    lien: '/emploi-du-temps',
    read_at: null,
    created_at: now,
  }));
  await upsertInChunks('notifications', notificationRows, 'user_id,dedup_key');

  console.log('Seed terminé.');
  console.log('Comptes de démo (mot de passe : Demo123!) :');
  console.log('  etudiant.a@demo.local      A1 — G1');
  console.log('  etudiant.b@demo.local      A1 — G1 (au-dessus du seuil)');
  console.log('  etudiant.autre@demo.local  A1 — G2 (accès ressource M1 refusé)');
  console.log('  enseignant@demo.local      A2 — Dr. Karim Haddad');
  console.log('  enseignant2@demo.local     A2 — Dr. Leila Mansouri');
  console.log('  n1@demo.local              N1 — Samir Boukhalfa');
  console.log('  doyen@demo.local           N2 — Doyenne Amina Cherif');
  console.log('  ats@demo.local             A3 — lecture EDT');
  console.log('  rectorat@demo.local        N3 — lecture globale');
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Seed échoué :', error);
    process.exit(1);
  });
