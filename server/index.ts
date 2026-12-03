import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import swaggerUi from 'swagger-ui-express';
import { openapi } from './openapi.js';
import apiRouter from './routes/api.js';
import { UPLOAD_ROOT } from './services/resources.js';

const app = express();
const port = Number(process.env.PORT || 4000);

app.use(
  cors({
    origin: process.env.APP_ORIGIN
      ? process.env.APP_ORIGIN.split(',').map((origin) => origin.trim())
      : true,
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

app.listen(port, () => {
  console.log(`API R2 Pédagogie : http://localhost:${port}`);
  console.log(`Swagger : http://localhost:${port}/api/docs`);
  console.log(`Uploads : ${UPLOAD_ROOT}`);
});
