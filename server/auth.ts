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

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const [, payload] = token.split('.');
    if (!payload) return null;
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Record<string, unknown>;
  } catch {
    return null;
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
      const payload = decodeJwtPayload(token);
      const serverUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
      const iss = typeof payload?.iss === 'string' ? payload.iss : '';
      const exp = typeof payload?.exp === 'number' ? payload.exp : 0;

      console.warn('[auth] getUser rejected token:', {
        reason: error?.message || 'no user',
        iss,
        serverUrl,
        nowSec: Math.floor(Date.now() / 1000),
        exp,
      });

      if (iss && serverUrl && !iss.startsWith(serverUrl)) {
        res.status(401).json({
          error:
            'Session invalide : le navigateur est connecté à un autre projet Supabase. Reconnectez-vous.',
        });
        return;
      }
      if (exp && exp < Math.floor(Date.now() / 1000)) {
        res.status(401).json({ error: 'Session expirée. Reconnectez-vous.' });
        return;
      }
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
