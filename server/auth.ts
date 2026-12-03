import type { NextFunction, Request, Response } from 'express';
import type { AuthClaims, Role } from '../shared/types.js';
import { auth } from './firebase.js';

export interface AuthUser extends AuthClaims {
  uid: string;
  email?: string;
  nom?: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) {
      res.status(401).json({ error: 'Authentification requise.' });
      return;
    }

    const decoded = await auth.verifyIdToken(token);
    const role = decoded.role as Role | undefined;
    if (!role) {
      res.status(403).json({ error: 'Profil non configuré.' });
      return;
    }

    req.user = {
      uid: decoded.uid,
      email: decoded.email,
      role,
      departement: decoded.departement as string | undefined,
      faculte: decoded.faculte as string | undefined,
      groupeIds: decoded.groupeIds as string[] | undefined,
      moduleIds: decoded.moduleIds as string[] | undefined,
    };
    next();
  } catch {
    res.status(401).json({ error: 'Session invalide ou expirée.' });
  }
}

export function requireRole(...roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({ error: 'Action non autorisée pour ce profil.' });
      return;
    }
    next();
  };
}

export function requireDepartmentScope(req: Request, res: Response): boolean {
  if (!req.user?.departement) {
    res.status(403).json({ error: 'Département non configuré.' });
    return false;
  }
  return true;
}
