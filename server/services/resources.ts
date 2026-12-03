import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { AuthUser } from '../auth.js';
import type { Resource, ResourceType, ResourceVersion } from '../../shared/types.js';
import { mapResource, mapResourceVersion, supabase } from '../supabase.js';
import { canManageModule, canReadResource } from '../rbac.js';
import { HttpError, safeJoin } from '../utils.js';
import { writeAudit } from './audit.js';
import { getGroup, getModule } from './sessions.js';

export const UPLOAD_ROOT = process.env.UPLOAD_DIR
  ? path.resolve(process.env.UPLOAD_DIR)
  : path.resolve(process.cwd(), 'server/uploads');

const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.ppt',
  '.pptx',
  '.mp4',
  '.doc',
  '.docx',
  '.txt',
]);
const ALLOWED_MIME = new Set([
  'application/pdf',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'video/mp4',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
]);
const MAX_SIZE = 25 * 1024 * 1024;

export function validateUpload(file: Express.Multer.File): void {
  if (!file) throw new HttpError(422, 'Aucun fichier fourni.');
  const ext = path.extname(file.originalname).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIME.has(file.mimetype)) {
    throw new HttpError(422, 'Format non autorisé. Formats acceptés : PDF, PPT/PPTX, MP4, DOC/DOCX, TXT.');
  }
  if (file.size > MAX_SIZE) {
    throw new HttpError(422, 'Fichier trop volumineux (25 Mo maximum).');
  }
}

async function storeFile(
  file: Express.Multer.File,
  relativeDirectory: string,
): Promise<{ relativePath: string; absolutePath: string }> {
  const ext = path.extname(file.originalname).toLowerCase();
  const filename = `${randomUUID()}${ext}`;
  const directory = safeJoin(UPLOAD_ROOT, relativeDirectory);
  await fs.mkdir(directory, { recursive: true });
  const absolutePath = path.join(directory, filename);
  await fs.writeFile(absolutePath, file.buffer);
  return {
    relativePath: path.join(relativeDirectory, filename).split(path.sep).join('/'),
    absolutePath,
  };
}

function parseType(type: string): ResourceType {
  const allowed: ResourceType[] = ['cours', 'td', 'annales', 'bibliographie', 'video'];
  if (!allowed.includes(type as ResourceType)) throw new HttpError(422, 'Type de ressource invalide.');
  return type as ResourceType;
}

export async function createResource(params: {
  actor: AuthUser;
  moduleId: string;
  type: string;
  intitule: string;
  audienceGroupeId?: string;
  file: Express.Multer.File;
}): Promise<Resource> {
  const { actor, moduleId, type, intitule, audienceGroupeId, file } = params;
  validateUpload(file);
  const module = await getModule(moduleId);
  if (!canManageModule(actor, module)) {
    throw new HttpError(403, 'Vous ne pouvez déposer que sur les modules que vous enseignez.');
  }
  if (audienceGroupeId) {
    const group = await getGroup(audienceGroupeId);
    if (group.departement !== module.departement) {
      throw new HttpError(422, 'Groupe hors du département du module.');
    }
  }
  const stored = await storeFile(file, `resources/${moduleId}`);
  const now = new Date().toISOString();
  const { data: teacher } = await supabase
    .from('users')
    .select('nom')
    .eq('id', actor.uid)
    .maybeSingle();
  const auteurNom = (teacher?.nom as string) || actor.email || 'Enseignant';
  const resourceId = `RESS-${randomUUID()}`;
  const title = intitule.trim() || file.originalname.replace(/\.[^.]+$/, '');
  const resource: Resource = {
    id: resourceId,
    moduleId,
    intitule: title,
    type: parseType(type),
    version: 1,
    fichier: stored.relativePath,
    fichierNom: file.originalname,
    mime: file.mimetype,
    taille: file.size,
    auteurId: actor.uid,
    auteurNom,
    date: now,
    audienceGroupeId: audienceGroupeId || null,
    departement: module.departement,
    faculte: module.faculte,
    moduleIntitule: module.intitule,
    currentVersion: 1,
    telechargements: 0,
  };

  const { error: resError } = await supabase.from('ressources').insert({
    id: resourceId,
    module_id: moduleId,
    intitule: title,
    type: resource.type,
    version: 1,
    current_version: 1,
    fichier: stored.relativePath,
    fichier_nom: file.originalname,
    mime: file.mimetype,
    taille: file.size,
    auteur_id: actor.uid,
    auteur_nom: auteurNom,
    date: now,
    audience_groupe_id: audienceGroupeId || null,
    departement: module.departement,
    faculte: module.faculte,
    module_intitule: module.intitule,
    telechargements: 0,
  });
  if (resError) throw new HttpError(500, resError.message);

  const { error: verError } = await supabase.from('ressource_versions').insert({
    id: 'v1',
    resource_id: resourceId,
    version: 1,
    fichier: stored.relativePath,
    fichier_nom: file.originalname,
    mime: file.mimetype,
    taille: file.size,
    auteur_id: actor.uid,
    auteur_nom: auteurNom,
    date: now,
    commentaire: 'Version initiale',
  });
  if (verError) {
    await supabase.from('ressources').delete().eq('id', resourceId);
    throw new HttpError(500, verError.message);
  }

  await writeAudit({
    actor,
    action: 'RESSOURCE_DEPOSEE',
    entite: 'ressource',
    entiteId: resourceId,
    metadata: { moduleId, type, audienceGroupeId: audienceGroupeId || null },
  });
  return resource;
}

export async function addResourceVersion(params: {
  actor: AuthUser;
  resourceId: string;
  file: Express.Multer.File;
  commentaire?: string;
}): Promise<Resource> {
  const { actor, resourceId, file, commentaire } = params;
  validateUpload(file);
  const { data: resRow, error: fetchError } = await supabase
    .from('ressources')
    .select('*')
    .eq('id', resourceId)
    .maybeSingle();
  if (fetchError) throw new HttpError(500, fetchError.message);
  if (!resRow) throw new HttpError(404, 'Ressource introuvable.');
  const resource = mapResource(resRow);
  const module = await getModule(resource.moduleId);
  if (!canManageModule(actor, module)) {
    throw new HttpError(403, 'Vous ne pouvez versionner que les modules que vous enseignez.');
  }
  const stored = await storeFile(file, `resources/${resource.moduleId}`);
  const now = new Date().toISOString();
  const { data: teacher } = await supabase
    .from('users')
    .select('nom')
    .eq('id', actor.uid)
    .maybeSingle();
  const auteurNom = (teacher?.nom as string) || actor.email || 'Enseignant';
  const nextVersion = resource.currentVersion + 1;

  const { error: verError } = await supabase.from('ressource_versions').insert({
    id: `v${nextVersion}`,
    resource_id: resourceId,
    version: nextVersion,
    fichier: stored.relativePath,
    fichier_nom: file.originalname,
    mime: file.mimetype,
    taille: file.size,
    auteur_id: actor.uid,
    auteur_nom: auteurNom,
    date: now,
    commentaire: commentaire?.trim() || `Version ${nextVersion}`,
  });
  if (verError) throw new HttpError(500, verError.message);

  const { data: updatedRow, error: updateError } = await supabase
    .from('ressources')
    .update({
      version: nextVersion,
      current_version: nextVersion,
      fichier: stored.relativePath,
      fichier_nom: file.originalname,
      mime: file.mimetype,
      taille: file.size,
      date: now,
      auteur_id: actor.uid,
      auteur_nom: auteurNom,
    })
    .eq('id', resourceId)
    .select('*')
    .single();
  if (updateError) throw new HttpError(500, updateError.message);

  await writeAudit({
    actor,
    action: 'RESSOURCE_VERSIONNEE',
    entite: 'ressource',
    entiteId: resourceId,
    metadata: { version: nextVersion },
  });
  return mapResource(updatedRow);
}

export async function getResourceDetail(
  resourceId: string,
  actor: AuthUser,
): Promise<{ resource: Resource; versions: ResourceVersion[] }> {
  const { data: resRow, error: fetchError } = await supabase
    .from('ressources')
    .select('*')
    .eq('id', resourceId)
    .maybeSingle();
  if (fetchError) throw new HttpError(500, fetchError.message);
  if (!resRow) throw new HttpError(404, 'Ressource introuvable.');
  const resource = mapResource(resRow);
  if (!canReadResource(actor, resource)) {
    throw new HttpError(403, 'Accès à cette ressource non autorisé.');
  }

  const { data: versionRows, error: verError } = await supabase
    .from('ressource_versions')
    .select('*')
    .eq('resource_id', resourceId)
    .order('version', { ascending: false });
  if (verError) throw new HttpError(500, verError.message);

  return {
    resource,
    versions: (versionRows || []).map(mapResourceVersion),
  };
}

export async function getResourceForDownload(
  resourceId: string,
  actor: AuthUser,
  versionId?: string,
): Promise<{ resource: Resource; version: ResourceVersion; absolutePath: string }> {
  const { resource, versions } = await getResourceDetail(resourceId, actor);
  const version = versionId
    ? versions.find((v) => v.id === versionId)
    : versions.find((v) => v.version === resource.currentVersion) || versions[0];
  if (!version) throw new HttpError(404, 'Version introuvable.');
  const absolutePath = safeJoin(UPLOAD_ROOT, version.fichier);
  try {
    await fs.access(absolutePath);
  } catch {
    throw new HttpError(404, 'Fichier introuvable sur le disque.');
  }

  await supabase
    .from('ressources')
    .update({ telechargements: (resource.telechargements || 0) + 1 })
    .eq('id', resourceId);

  return { resource, version, absolutePath };
}

export async function listResources(moduleId: string, actor: AuthUser): Promise<Resource[]> {
  const module = await getModule(moduleId);
  if (
    !canReadResource(actor, {
      moduleId,
      departement: module.departement,
      faculte: module.faculte,
      audienceGroupeId: null,
    })
  ) {
    throw new HttpError(403, 'Accès au module non autorisé.');
  }

  const { data, error } = await supabase
    .from('ressources')
    .select('*')
    .eq('module_id', moduleId)
    .order('date', { ascending: false });
  if (error) throw new HttpError(500, error.message);

  return (data || [])
    .map(mapResource)
    .filter((resource) => canReadResource(actor, resource));
}
