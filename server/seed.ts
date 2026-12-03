import fs from 'node:fs/promises';
import path from 'node:path';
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
import { auth, db } from './firebase.js';

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'demo-vanguard';
const SEMESTER = '2026-S1';
const DEMO_PASSWORD = 'Demo123!';
const DEPT_INFO = 'Département Informatique';
const DEPT_MATH = 'Département Mathématiques';
const FACULTY = 'Faculté des Sciences';
const UPLOAD_ROOT = path.resolve(process.cwd(), 'server/uploads');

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

function mondayOf(date: Date): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = copy.getDay() || 7;
  copy.setDate(copy.getDate() - day + 1);
  return copy;
}

async function ensureAuthUser(
  email: string,
  displayName: string,
  claims: Record<string, unknown>,
) {
  let user;
  try {
    user = await auth.getUserByEmail(email);
    await auth.updateUser(user.uid, { password: DEMO_PASSWORD, displayName });
  } catch {
    user = await auth.createUser({ email, password: DEMO_PASSWORD, displayName });
  }
  await auth.setCustomUserClaims(user.uid, claims);
  return user;
}

async function deleteCollection(name: string): Promise<void> {
  const snap = await db.collection(name).get();
  for (const doc of snap.docs) {
    await db.recursiveDelete(doc.ref);
  }
}

async function clearData(): Promise<void> {
  for (const collection of [
    'users',
    'groupes',
    'modules',
    'salles',
    'seances',
    'presences',
    'justificatifs',
    'ressources',
    'auditLogs',
  ]) {
    await deleteCollection(collection);
  }
}

async function writeInChunks<T extends { id: string }>(
  collection: string,
  items: T[],
): Promise<void> {
  for (let i = 0; i < items.length; i += 400) {
    const batch = db.batch();
    for (const item of items.slice(i, i + 400)) {
      const { id, ...data } = item;
      batch.set(db.collection(collection).doc(id), data);
    }
    await batch.commit();
  }
}

async function main(): Promise<void> {
  console.log(`Seed Firestore/Auth sur le projet ${PROJECT_ID}…`);
  if (process.argv.includes('--reset')) {
    const realTarget =
      process.env.USE_EMULATORS === 'false' || process.env.NODE_ENV === 'production';
    if (realTarget && process.env.ALLOW_PROD_SEED !== 'true') {
      console.error(
        'Refus de réinitialiser un projet Firebase réel. ' +
          'Utilise ALLOW_PROD_SEED=true uniquement sur un projet dédié à la démo.',
      );
      process.exit(1);
    }
    console.log('Suppression des collections de démo…');
    await clearData();
  }

  const demoStudentA = await ensureAuthUser('etudiant.a@demo.local', 'Amine Benali', {
    role: 'A1',
    departement: DEPT_INFO,
    faculte: FACULTY,
    groupeIds: ['G1'],
    moduleIds: ['M1', 'M2', 'M3'],
  });
  const demoStudentB = await ensureAuthUser('etudiant.b@demo.local', 'Sara Khelifi', {
    role: 'A1',
    departement: DEPT_INFO,
    faculte: FACULTY,
    groupeIds: ['G1'],
    moduleIds: ['M1', 'M2', 'M3'],
  });
  const demoStudentOther = await ensureAuthUser('etudiant.autre@demo.local', 'Yacine Boudiaf', {
    role: 'A1',
    departement: DEPT_INFO,
    faculte: FACULTY,
    groupeIds: ['G2'],
    moduleIds: ['M2', 'M3', 'M5'],
  });
  const demoTeacher = await ensureAuthUser('enseignant@demo.local', 'Dr. Karim Haddad', {
    role: 'A2',
    departement: DEPT_INFO,
    faculte: FACULTY,
    moduleIds: ['M1', 'M2'],
  });
  const demoTeacher2 = await ensureAuthUser('enseignant2@demo.local', 'Dr. Leila Mansouri', {
    role: 'A2',
    departement: DEPT_INFO,
    faculte: FACULTY,
    moduleIds: ['M2', 'M3', 'M5'],
  });
  const demoN1 = await ensureAuthUser('n1@demo.local', 'Samir Boukhalfa', {
    role: 'N1',
    departement: DEPT_INFO,
    faculte: FACULTY,
  });
  const demoN2 = await ensureAuthUser('doyen@demo.local', 'Doyenne Amina Cherif', {
    role: 'N2',
    departement: DEPT_INFO,
    faculte: FACULTY,
  });
  const demoAts = await ensureAuthUser('ats@demo.local', 'Nadia ATS', {
    role: 'A3',
    departement: DEPT_INFO,
    faculte: FACULTY,
  });
  const demoN3 = await ensureAuthUser('rectorat@demo.local', 'Rectorat', {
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

  const groups: Group[] = [
    {
      id: 'G1',
      libelle: 'L3 Informatique A',
      specialite: 'Informatique',
      niveau: 'L3',
      section: 'A',
      etudiants: group1Students,
      departement: DEPT_INFO,
      faculte: FACULTY,
    },
    {
      id: 'G2',
      libelle: 'L3 Informatique B',
      specialite: 'Informatique',
      niveau: 'L3',
      section: 'B',
      etudiants: group2Students,
      departement: DEPT_INFO,
      faculte: FACULTY,
    },
    {
      id: 'G3',
      libelle: 'M1 Mathématiques',
      specialite: 'Mathématiques',
      niveau: 'M1',
      section: 'A',
      etudiants: group3Students,
      departement: DEPT_MATH,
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

  await writeInChunks('users', userDocs);
  await writeInChunks('groupes', groups);
  await writeInChunks('modules', modules);
  await writeInChunks('salles', rooms.map((room) => ({ id: room.code, ...room })));

  const today = new Date();
  const todayIso = isoDate(today);
  const monday = mondayOf(today);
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
      groupeLibelle: group.libelle,
      enseignantNom: teacherName,
      salleLibelle: `${room.code} — ${room.batiment}`,
      createdAt: now,
      publishedAt: statut === 'publiee' ? now : undefined,
    };
  };

  const sessions: Session[] = [
    baseSession('SEANCE-G2-M2-LUN', modules[1], 'CM', groups[1], demoTeacher2.uid, 'Dr. Leila Mansouri', 'B201', isoDate(monday), '08:00', '10:00'),
    baseSession('SEANCE-G2-M3-MAR', modules[2], 'TD', groups[1], demoTeacher2.uid, 'Dr. Leila Mansouri', 'B202', isoDate(addDays(monday, 1)), '10:00', '11:30'),
    baseSession('SEANCE-G2-M5-MER', modules[4], 'CM', groups[1], 'ENS-04', 'Dr. Hana Zerrouki', 'AMPHI-1', isoDate(addDays(monday, 2)), '14:00', '16:00'),
    baseSession('SEANCE-G3-M4-LUN', modules[3], 'CM', groups[2], 'ENS-03', 'Pr. Mourad Saidi', 'AMPHI-1', isoDate(monday), '10:00', '12:00'),
    baseSession('SEANCE-G3-M5-MAR', modules[4], 'TD', groups[2], 'ENS-04', 'Dr. Hana Zerrouki', 'C301', isoDate(addDays(monday, 1)), '08:00', '10:00'),
    baseSession('SEANCE-G3-M6-MER', modules[5], 'TD', groups[2], 'ENS-05', 'Mme Salima Kaci', 'C302', isoDate(addDays(monday, 2)), '10:00', '11:30'),
    baseSession(
      'SEANCE-DEMO-M1',
      modules[0],
      'TD',
      groups[0],
      demoTeacher.uid,
      'Dr. Karim Haddad',
      'A101',
      todayIso,
      demoDebut,
      demoFin,
    ),
  ];

  for (let i = 1; i <= 15; i += 1) {
    const day = isoDate(addDays(monday, -7 * i));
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

  await writeInChunks('seances', sessions);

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
  await writeInChunks('presences', presences);

  const resourcesDir = path.join(UPLOAD_ROOT, 'resources');
  await fs.mkdir(path.join(resourcesDir, 'M1'), { recursive: true });
  await fs.mkdir(path.join(resourcesDir, 'M2'), { recursive: true });
  const algoFile = path.join(resourcesDir, 'M1', 'support-algo.txt');
  const bddFile = path.join(resourcesDir, 'M2', 'td-bdd-g1.txt');
  await fs.writeFile(
    algoFile,
    'Support de cours — Algorithmique avancée\nComplexité, récurrence, structures de données.\n',
    'utf8',
  );
  await fs.writeFile(
    bddFile,
    'TD Bases de données — Groupe G1\nExercices de modélisation et de requêtes SQL.\n',
    'utf8',
  );
  const algoStat = await fs.stat(algoFile);
  const bddStat = await fs.stat(bddFile);

  const algoResource: Resource = {
    id: 'RESS-M1-BIB-1',
    moduleId: 'M1',
    intitule: 'Support de cours — Algorithmique',
    type: 'bibliographie',
    version: 1,
    fichier: 'resources/M1/support-algo.txt',
    fichierNom: 'support-algo.txt',
    mime: 'text/plain',
    taille: algoStat.size,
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
    fichier: 'resources/M2/td-bdd-g1.txt',
    fichierNom: 'td-bdd-g1.txt',
    mime: 'text/plain',
    taille: bddStat.size,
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
  await writeInChunks('ressources', [algoResource, bddResource]);

  const versions: { id: string; data: ResourceVersion; resourceId: string }[] = [
    {
      id: 'v1',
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
      id: 'v1',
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
  for (const version of versions) {
    await db
      .collection('ressources')
      .doc(version.resourceId)
      .collection('versions')
      .doc(version.id)
      .set(version.data);
  }

  const notifications = [
    {
      id: 'bienvenue',
      type: 'systeme' as const,
      titre: 'Bienvenue sur R2 Pédagogie',
      message: 'Votre espace pédagogique est prêt. Consultez votre emploi du temps et vos ressources.',
      lien: '/emploi-du-temps',
      readAt: null,
      createdAt: now,
    },
  ];
  for (const user of userDocs) {
    for (const notification of notifications) {
      await db
        .collection('users')
        .doc(user.id)
        .collection('notifications')
        .doc(notification.id)
        .set(notification);
    }
  }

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
