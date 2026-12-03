import type { NextFunction, Request, Response } from 'express';
import type { AuthClaims, Role } from '../shared/types.js';
import { supabase } from './supabase.js';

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

    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data.user) {
      res.status(401).json({ error: 'Session invalide ou expirée.' });
      return;
    }

    const claims = (data.user.app_metadata || {}) as Partial<AuthClaims>;
    const role = claims.role as Role | undefined;
    if (!role) {
      res.status(403).json({ error: 'Profil non configuré.' });
      return;
    }

    req.user = {
      uid: data.user.id,
      email: data.user.email,
      role,
      departement: claims.departement,
      faculte: claims.faculte,
      groupeIds: Array.isArray(claims.groupeIds) ? claims.groupeIds : undefined,
      moduleIds: Array.isArray(claims.moduleIds) ? claims.moduleIds : undefined,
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
