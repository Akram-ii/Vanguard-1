import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import { readBuildInfo } from '../shared/buildInfo.js';
import swaggerUi from 'swagger-ui-express';
import { openapi } from './openapi.js';
import apiRouter from './routes/api.js';
import { getLanIpv4Addresses } from './network.js';
import { createOriginChecker, createRateLimiter, rateLimitKey, securityHeaders } from './security.js';
import { startAbsenceDetectionLoop, startMonthlyReportLoop } from './services/teacherAbsences.js';
import { autoRemindCampaigns } from './services/voeuxDept.js';
import {
  JUSTIFICATIONS_BUCKET,
  RESOURCES_BUCKET,
  ensureStorageBuckets,
} from './storage.js';

const app = express();

// Identifiant de build (provenance du code) sur chaque réponse.
const buildId = readBuildInfo()?.i;
app.use((_req, res, next) => {
  if (buildId) res.setHeader('X-Build-Id', buildId);
  next();
});
const port = Number(process.env.PORT || 4000);

const configuredOrigins = (process.env.APP_ORIGIN || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

// Derrière un proxy (Docker, Nginx) : TRUST_PROXY=1 pour lire la vraie adresse IP du client.
if (process.env.TRUST_PROXY) {
  const value = process.env.TRUST_PROXY;
  app.set('trust proxy', /^\d+$/.test(value) ? Number(value) : value === 'true' ? true : value);
}
app.disable('x-powered-by');

// En-têtes de sécurité : CSP, anti-clickjacking, nosniff, HSTS derrière HTTPS.
app.use(securityHeaders({ hsts: true }));

// CORS : le site lui-même, APP_ORIGIN, APP_PUBLIC_URL et le réseau local (APP_ALLOW_LAN=false pour le couper).
const isAllowedOrigin = createOriginChecker({
  allowed: configuredOrigins,
  publicUrl: process.env.APP_PUBLIC_URL,
  allowLan: process.env.APP_ALLOW_LAN !== 'false',
});
app.use(
  cors((req, callback) => {
    const origin = req.header('origin');
    callback(null, { origin: isAllowedOrigin(origin, req.headers.host), credentials: true });
  }),
);

// Limitation des requêtes : par utilisateur connecté (empreinte du jeton), sinon par adresse IP.
const minutes = (n: number) => n * 60_000;
app.use('/api', createRateLimiter({ windowMs: minutes(5), max: Number(process.env.RATE_LIMIT_MAX || 1000) }));
const writeLimiter = createRateLimiter({
  windowMs: minutes(5),
  max: Number(process.env.RATE_LIMIT_WRITE_MAX || 300),
  key: (req) => 'w:' + rateLimitKey(req),
});
app.use('/api', (req, res, next) => (req.method === 'GET' || req.method === 'OPTIONS' ? next() : writeLimiter(req, res, next)));
app.use(
  '/api/qr/scan',
  createRateLimiter({
    windowMs: minutes(1),
    max: 15,
    key: (req) => 'qr:' + rateLimitKey(req),
    message: 'Trop de scans en peu de temps. Réessayez dans une minute.',
  }),
);
app.use(express.json({ limit: '2mb' }));

app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openapi, { customSiteTitle: 'API R2 Pédagogie' }));
app.get('/api/openapi.json', (_req, res) => res.json(openapi));
app.use('/api', apiRouter);

app.use(
  (
    error: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    const status =
      typeof error === 'object' && error !== null && 'status' in error
        ? Number((error as { status: number }).status)
        : 500;
    const message =
      error instanceof Error ? error.message : 'Erreur serveur inattendue.';
    const details =
      typeof error === 'object' && error !== null && 'details' in error
        ? (error as { details?: unknown }).details
        : undefined;
    if (status >= 500) console.error(error);
    res.status(status).json({ error: message, ...(details ? { details } : {}) });
  },
);

const dist = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(dist, 'index.html'));
  });
}

// RG-14 : détection automatique des absences enseignants (aucun appel 15 min après le début).
startAbsenceDetectionLoop();
// AE-08 : synthèse mensuelle des absences d'enseignants envoyée aux doyens (une fois par mois).
startMonthlyReportLoop();
// RG-17 : relance automatique des fiches de vœux deux jours avant la clôture (vérifiée toutes les heures).
const remind = () => void autoRemindCampaigns().catch(() => undefined);
setTimeout(remind, 10_000);
setInterval(remind, 60 * 60_000).unref();

ensureStorageBuckets().catch((error) => {
  console.warn(
    `[storage] Vérification des buckets Supabase impossible : ${
      error instanceof Error ? error.message : String(error)
    }`,
  );
});

app.listen(port, '0.0.0.0', () => {
  console.log(`API R2 Pédagogie : http://localhost:${port}`);
  const lanIps = getLanIpv4Addresses();
  if (lanIps.length) {
    console.log(`Accès réseau local (Vite) : ${lanIps.map((ip) => `http://${ip}:5173`).join(' | ')}`);
  }
  console.log(`Swagger : http://localhost:${port}/api/docs`);
  console.log(`Stockage : Supabase Storage (${RESOURCES_BUCKET}, ${JUSTIFICATIONS_BUCKET})`);
  if (
    process.env.SUPABASE_URL &&
    process.env.VITE_SUPABASE_URL &&
    process.env.SUPABASE_URL !== process.env.VITE_SUPABASE_URL
  ) {
    console.warn(
      `[ATTENTION] SUPABASE_URL (${process.env.SUPABASE_URL}) != VITE_SUPABASE_URL (${process.env.VITE_SUPABASE_URL})`,
    );
  }
});
