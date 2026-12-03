import type { AuthUser } from './auth.js';
import type { Module, Session } from '../shared/types.js';

export function isN1(user: AuthUser): boolean {
  return user.role === 'N1';
}

export function isTeacher(user: AuthUser): boolean {
  return user.role === 'A2';
}

export function isStudent(user: AuthUser): boolean {
  return user.role === 'A1';
}

export function canManageDepartment(user: AuthUser, department?: string): boolean {
  return user.role === 'N1' && !!department && user.departement === department;
}

export function canReadDepartment(user: AuthUser, department?: string): boolean {
  if (user.role === 'N3' || user.role === 'A3') return true;
  if (user.role === 'N1') return user.departement === department;
  if (user.role === 'N2') return true;
  return false;
}

export function canReadSession(user: AuthUser, session: Session): boolean {
  if (user.role === 'N3' || user.role === 'A3') return true;
  if (user.role === 'N2') return user.faculte === session.faculte;
  if (user.role === 'N1') return user.departement === session.departement;
  if (user.role === 'A2') return user.uid === session.enseignantId;
  if (user.role === 'A1') return (user.groupeIds || []).includes(session.groupeId);
  return false;
}

export function canRecordAttendance(user: AuthUser, session: Session): boolean {
  return user.role === 'A2' && user.uid === session.enseignantId && session.statut !== 'annulee';
}

export function canManageModule(user: AuthUser, module: Module): boolean {
  if (user.role !== 'A2') return false;
  return (user.moduleIds || []).includes(module.id);
}

export function canReadResource(
  user: AuthUser,
  resource: {
    departement: string;
    faculte: string;
    moduleId: string;
    audienceGroupeId?: string | null;
    auteurId?: string;
  },
): boolean {
  if (user.role === 'N3') return true;
  if (user.role === 'N1') return user.departement === resource.departement;
  if (user.role === 'N2') return user.faculte === resource.faculte;
  if (user.role === 'A2') {
    if (resource.auteurId && resource.auteurId === user.uid) return true;
    return (user.moduleIds || []).includes(resource.moduleId);
  }
  if (user.role === 'A1') {
    const moduleAllowed = (user.moduleIds || []).includes(resource.moduleId);
    const groupAllowed =
      !resource.audienceGroupeId ||
      (user.groupeIds || []).includes(resource.audienceGroupeId);
    return moduleAllowed && groupAllowed;
  }
  return false;
}
