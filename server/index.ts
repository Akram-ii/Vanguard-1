import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import swaggerUi from 'swagger-ui-express';
import { openapi } from './openapi.js';
import apiRouter from './routes/api.js';
import { getLanIpv4Addresses } from './network.js';
import { startAbsenceDetectionLoop, startMonthlyReportLoop } from './services/teacherAbsences.js';
import { autoRemindCampaigns } from './services/voeuxDept.js';
import {
  JUSTIFICATIONS_BUCKET,
  RESOURCES_BUCKET,
  ensureStorageBuckets,
} from './storage.js';

const app = express();
const port = Number(process.env.PORT || 4000);

const configuredOrigins = (process.env.APP_ORIGIN || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

function isLanOrLocalOrigin(origin: string): boolean {
  try {
    const url = new URL(origin);
    const host = url.hostname;
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1') return true;
    if (host.startsWith('192.168.') || host.startsWith('10.')) return true;
    const match172 = /^172\.(\d+)\./.exec(host);
    if (match172) {
      const second = Number(match172[1]);
      if (second >= 16 && second <= 31) return true;
    }
    return false;
  } catch {
    return false;
  }
}

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      if (configuredOrigins.includes(origin) || isLanOrLocalOrigin(origin)) {
        return callback(null, true);
      }
      if (!configuredOrigins.length) return callback(null, true);
      return callback(null, false);
    },
    credentials: true,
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
