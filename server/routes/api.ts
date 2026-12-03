import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import type { AuthUser } from '../auth.js';
import { requireAuth } from '../auth.js';
import type { Group, Module, Session, UserProfile } from '../../shared/types.js';
import { db } from '../firebase.js';
import { canReadResource } from '../rbac.js';
import {
  attendanceSchema,
  justificationDecisionSchema,
  qrScanSchema,
  qrValidationSchema,
  resourceMetadataSchema,
  sessionInputSchema,
} from '../schemas.js';
import { asyncHandler, HttpError, safeJoin, withId } from '../utils.js';
import {
  closeAttendance,
  decideJustification,
  getJustification,
  getRoster,
  listJustifications,
  saveAttendance,
  submitJustification,
} from '../services/attendance.js';
import { notifyUser } from '../services/notifications.js';
import { issueQrToken, scanQr, validateQrScan } from '../services/qr.js';
import {
  createResource,
  addResourceVersion,
  getResourceDetail,
  getResourceForDownload,
  listResources,
  UPLOAD_ROOT,
  validateUpload,
} from '../services/resources.js';
import {
  createSession,
  getGroup,
  getRoom,
  getSession,
  publishTimetable,
  updateDraftSession,
} from '../services/sessions.js';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

const progesIdempotency = new Map<string, unknown>();

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new HttpError(422, 'Données invalides.', result.error.flatten());
  }
  return result.data;
}

async function docsByIds<T>(collection: string, ids: string[]): Promise<(T & { id: string })[]> {
  const unique = [...new Set(ids)].filter(Boolean);
  const docs = await Promise.all(unique.map((id) => db.collection(collection).doc(id).get()));
  return docs
    .filter((doc) => doc.exists)
    .map((doc) => (withId<T>(doc.id, doc.data())));
}

router.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'r2-pedagogie', time: new Date().toISOString() });
});

router.get(
  '/mock/r13/availability',
  asyncHandler(async (req, res) => {
    const code = String(req.query.room || req.query.code || '');
    if (!code) throw new HttpError(422, 'Salle obligatoire.');
    const room = await getRoom(code);
    res.json({
      room: room.code,
      available: room.statut !== 'maintenance',
      status: room.statut,
      source: 'R13-mock',
      checkedAt: new Date().toISOString(),
    });
  }),
);

router.get(
  '/mock/r13/rooms',
  asyncHandler(async (_req, res) => {
    const snap = await db.collection('salles').get();
    res.json(snap.docs.map((doc) => ({ code: doc.id, ...doc.data() })));
  }),
);

router.get(
  '/mock/progres/groupes/:id/etudiants',
  asyncHandler(async (req, res) => {
    const group = await getGroup(String(req.params.id));
    res.json({ groupId: group.id, students: group.etudiants });
  }),
);

router.post(
  '/mock/progres/absences',
  asyncHandler(async (req, res) => {
    const key = String(req.headers['idempotency-key'] || req.body?.idempotencyKey || '');
    if (!key) throw new HttpError(422, 'Idempotency-Key obligatoire.');
    if (progesIdempotency.has(key)) {
      return res.json({ ok: true, duplicate: true, idempotencyKey: key });
    }
    progesIdempotency.set(key, req.body);
    return res.status(201).json({ ok: true, duplicate: false, idempotencyKey: key });
  }),
);

router.use(requireAuth);

router.get(
  '/me',
  asyncHandler(async (req, res) => {
    const user = req.user as AuthUser;
    const snap = await db.collection('users').doc(user.uid).get();
    res.json({
      uid: user.uid,
      email: user.email,
      role: user.role,
      departement: user.departement,
      faculte: user.faculte,
      groupeIds: user.groupeIds || [],
      moduleIds: user.moduleIds || [],
      profile: snap.exists ? withId<Record<string, unknown>>(snap.id, snap.data()) : null,
    });
  }),
);

router.get(
  '/catalog',
  asyncHandler(async (req, res) => {
    const user = req.user as AuthUser;
    let modules: (Module & { id: string })[] = [];
    let groups: (Group & { id: string })[] = [];
    let teachers: (UserProfile & { id: string })[] = [];
    let rooms: unknown[] = [];

    if (user.role === 'N1') {
      const [mods, grps, teach, rms] = await Promise.all([
        db.collection('modules').where('departement', '==', user.departement).get(),
        db.collection('groupes').where('departement', '==', user.departement).get(),
        db.collection('users').where('profil', '==', 'A2').where('departement', '==', user.departement).get(),
        db.collection('salles').get(),
      ]);
      modules = mods.docs.map((doc) => (withId<Module>(doc.id, doc.data())));
      groups = grps.docs.map((doc) => (withId<Group>(doc.id, doc.data())));
      teachers = teach.docs.map((doc) => (withId<UserProfile>(doc.id, doc.data())));
      rooms = rms.docs.map((doc) => (withId<Record<string, unknown>>(doc.id, doc.data())));
    } else if (user.role === 'A2') {
      modules = await docsByIds<Module>('modules', user.moduleIds || []);
      const sessions = await db.collection('seances').where('enseignantId', '==', user.uid).get();
      const groupIds = [...new Set(sessions.docs.map((doc) => doc.data().groupeId as string))];
      groups = await docsByIds<Group>('groupes', groupIds);
      const self = await db.collection('users').doc(user.uid).get();
      if (self.exists) teachers = [withId<UserProfile>(self.id, self.data())];
      const rms = await db.collection('salles').get();
      rooms = rms.docs.map((doc) => (withId<Record<string, unknown>>(doc.id, doc.data())));
    } else if (user.role === 'A1') {
      modules = await docsByIds<Module>('modules', user.moduleIds || []);
      groups = await docsByIds<Group>('groupes', user.groupeIds || []);
      const rms = await db.collection('salles').get();
      rooms = rms.docs.map((doc) => (withId<Record<string, unknown>>(doc.id, doc.data())));
    } else {
      const [mods, grps, teach, rms] = await Promise.all([
        db.collection('modules').get(),
        db.collection('groupes').get(),
        db.collection('users').where('profil', '==', 'A2').get(),
        db.collection('salles').get(),
      ]);
      modules = mods.docs.map((doc) => (withId<Module>(doc.id, doc.data())));
      groups = grps.docs.map((doc) => (withId<Group>(doc.id, doc.data())));
      teachers = teach.docs.map((doc) => (withId<UserProfile>(doc.id, doc.data())));
      rooms = rms.docs.map((doc) => (withId<Record<string, unknown>>(doc.id, doc.data())));
    }

    res.json({ modules, groups, teachers, rooms });
  }),
);

router.get(
  '/sessions',
  asyncHandler(async (req, res) => {
    const user = req.user as AuthUser;
    const semestre = String(req.query.semestre || '2026-S1');
    let query = db.collection('seances').where('semestre', '==', semestre) as FirebaseFirestore.Query;
    if (user.role === 'A1') {
      const ids = user.groupeIds || [];
      if (!ids.length) return res.json([]);
      query = query.where('groupeId', 'in', ids.slice(0, 10));
    } else if (user.role === 'A2') {
      query = query.where('enseignantId', '==', user.uid);
    } else if (user.role === 'N1') {
      query = query.where('departement', '==', user.departement);
    } else if (user.role === 'N2') {
      query = query.where('faculte', '==', user.faculte);
    }
    const snap = await query.get();
    res.json(
      snap.docs
        .map((doc) => withId<Session>(doc.id, doc.data()))
        .sort((a, b) => String(a.jour).localeCompare(String(b.jour))),
    );
  }),
);

router.post(
  '/sessions',
  asyncHandler(async (req, res) => {
    const input = parse(sessionInputSchema, req.body);
    const session = await createSession(input, req.user as AuthUser);
    res.status(201).json(session);
  }),
);

router.patch(
  '/sessions/:id',
  asyncHandler(async (req, res) => {
    const input = parse(sessionInputSchema, req.body);
    const session = await updateDraftSession(String(req.params.id), input, req.user as AuthUser);
    res.json(session);
  }),
);

router.post(
  '/timetable/publish',
  asyncHandler(async (req, res) => {
    const semestre = String(req.body?.semestre || '2026-S1');
    const result = await publishTimetable(req.user as AuthUser, semestre);
    res.json(result);
  }),
);

router.get(
  '/rooms/:code/availability',
  asyncHandler(async (req, res) => {
    const room = await getRoom(String(req.params.code));
    res.json({
      code: room.code,
      disponible: room.statut !== 'maintenance',
      statut: room.statut,
      source: 'R13-mock',
    });
  }),
);

router.get(
  '/sessions/:id/qr/token',
  asyncHandler(async (req, res) => {
    const data = await issueQrToken(String(req.params.id), req.user as AuthUser);
    res.json(data);
  }),
);

router.post(
  '/qr/scan',
  asyncHandler(async (req, res) => {
    const input = parse(qrScanSchema, req.body);
    const result = await scanQr(input.token, req.user as AuthUser);
    res.status(result.duplicate ? 200 : 201).json(result);
  }),
);

router.post(
  '/sessions/:id/qr/validate',
  asyncHandler(async (req, res) => {
    const input = parse(qrValidationSchema, req.body);
    const presence = await validateQrScan({
      sessionId: String(req.params.id),
      etudiantId: input.etudiantId,
      decision: input.decision,
      actor: req.user as AuthUser,
    });
    res.json(presence);
  }),
);

router.get(
  '/sessions/:id/roster',
  asyncHandler(async (req, res) => {
    const user = req.user as AuthUser;
    if (user.role === 'A1' || user.role === 'A3') {
      throw new HttpError(403, 'Liste d’appel réservée aux enseignants et aux responsables.');
    }
    const data = await getRoster(String(req.params.id), user);
    res.json(data);
  }),
);

router.post(
  '/sessions/:id/attendance',
  asyncHandler(async (req, res) => {
    const input = parse(attendanceSchema, req.body);
    const result = await saveAttendance(String(req.params.id), input.records, req.user as AuthUser);
    res.json(result);
  }),
);

router.post(
  '/sessions/:id/close',
  asyncHandler(async (req, res) => {
    const result = await closeAttendance(String(req.params.id), req.user as AuthUser);
    res.json(result);
  }),
);

router.get(
  '/me/absences',
  asyncHandler(async (req, res) => {
    const user = req.user as AuthUser;
    if (user.role !== 'A1') {
      throw new HttpError(403, 'Réservé aux étudiants.');
    }
    const { getStudentAbsenceDashboard } = await import('../services/rates.js');
    const data = await getStudentAbsenceDashboard(
      user.uid,
      user.moduleIds || [],
      user.groupeIds || [],
    );
    res.json(data);
  }),
);

router.post(
  '/absences/:presenceId/justification',
  upload.single('fichier'),
  asyncHandler(async (req, res) => {
    const file = req.file;
    if (!file) throw new HttpError(422, 'Fichier obligatoire.');
    const allowed = ['application/pdf', 'image/jpeg', 'image/png'];
    if (!allowed.includes(file.mimetype) || file.size > 10 * 1024 * 1024) {
      throw new HttpError(422, 'Justificatif accepté : PDF, JPG ou PNG, 10 Mo maximum.');
    }
    const ext = path.extname(file.originalname).toLowerCase() || '.bin';
    const relativeDir = `justifications/${req.user!.uid}`;
    const directory = safeJoin(UPLOAD_ROOT, relativeDir);
    await fs.mkdir(directory, { recursive: true });
    const filename = `${randomUUID()}${ext}`;
    await fs.writeFile(path.join(directory, filename), file.buffer);
    const justification = await submitJustification({
      presenceId: String(req.params.presenceId),
      actor: req.user as AuthUser,
      fichier: `${relativeDir}/${filename}`,
      fichierNom: file.originalname,
    });
    res.status(201).json(justification);
  }),
);

router.get(
  '/justifications',
  asyncHandler(async (req, res) => {
    const statut = req.query.statut
      ? (String(req.query.statut) as 'en_attente' | 'accepte' | 'refuse')
      : undefined;
    const justifications = await listJustifications(req.user as AuthUser, statut);
    res.json(justifications);
  }),
);

router.patch(
  '/justifications/:id',
  asyncHandler(async (req, res) => {
    const input = parse(justificationDecisionSchema, req.body);
    const justification = await decideJustification({
      id: String(req.params.id),
      actor: req.user as AuthUser,
      statut: input.statut,
      motif: input.motif || '',
    });
    res.json(justification);
  }),
);

router.get(
  '/justifications/:id/file',
  asyncHandler(async (req, res) => {
    const justification = await getJustification(String(req.params.id));
    const user = req.user as AuthUser;
    const allowed =
      user.role === 'N3' ||
      (user.role === 'N1' && user.departement === justification.departement) ||
      (user.role === 'N2' && user.faculte === justification.faculte) ||
      (user.role === 'A2' && user.uid === justification.enseignantId) ||
      (user.role === 'A1' && user.uid === justification.etudiantId);
    if (!allowed) throw new HttpError(403, 'Accès au justificatif non autorisé.');
    const absolutePath = safeJoin(UPLOAD_ROOT, justification.fichier);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.download(absolutePath, justification.fichierNom);
  }),
);

router.get(
  '/resources',
  asyncHandler(async (req, res) => {
    const moduleId = String(req.query.moduleId || '');
    if (!moduleId) throw new HttpError(422, 'moduleId obligatoire.');
    const resources = await listResources(moduleId, req.user as AuthUser);
    res.json(resources);
  }),
);

router.post(
  '/resources',
  upload.single('fichier'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new HttpError(422, 'Fichier obligatoire.');
    validateUpload(req.file);
    const metadata = parse(resourceMetadataSchema, req.body);
    const resource = await createResource({
      actor: req.user as AuthUser,
      moduleId: metadata.moduleId,
      type: metadata.type,
      intitule: metadata.intitule || '',
      audienceGroupeId: metadata.audienceGroupeId || undefined,
      file: req.file,
    });
    res.status(201).json(resource);
  }),
);

router.get(
  '/resources/:id',
  asyncHandler(async (req, res) => {
    const detail = await getResourceDetail(String(req.params.id), req.user as AuthUser);
    res.json(detail);
  }),
);

router.post(
  '/resources/:id/versions',
  upload.single('fichier'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new HttpError(422, 'Fichier obligatoire.');
    validateUpload(req.file);
    const resource = await addResourceVersion({
      actor: req.user as AuthUser,
      resourceId: String(req.params.id),
      file: req.file,
      commentaire: String(req.body?.commentaire || ''),
    });
    res.status(201).json(resource);
  }),
);

router.get(
  '/resources/:id/download',
  asyncHandler(async (req, res) => {
    const versionId = req.query.version ? String(req.query.version) : undefined;
    const { resource, version, absolutePath } = await getResourceForDownload(
      String(req.params.id),
      req.user as AuthUser,
      versionId,
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.download(absolutePath, `${resource.intitule}-v${version.version}${path.extname(version.fichierNom)}`);
  }),
);

router.post(
  '/notifications/:id/read',
  asyncHandler(async (req, res) => {
    const ref = db
      .collection('users')
      .doc(req.user!.uid)
      .collection('notifications')
      .doc(String(req.params.id));
    const snap = await ref.get();
    if (!snap.exists) throw new HttpError(404, 'Notification introuvable.');
    await ref.update({ readAt: new Date().toISOString() });
    res.json({ ok: true });
  }),
);

export default router;
