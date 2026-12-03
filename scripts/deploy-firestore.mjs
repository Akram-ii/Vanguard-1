#!/usr/bin/env node
/**
 * Déploie les règles et index Firestore avec les identifiants de `firebase login`.
 *
 * Le CLI Firebase 14 est utilisé pour les émulateurs, mais son contrôle
 * préalable de `serviceusage.googleapis.com` peut échouer derrière certains
 * proxys. Ce script appelle directement les API Rules/Firestore avec le jeton
 * OAuth de l'utilisateur connecté, sans exposer de secret dans le dépôt.
 */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  clientId as firebaseClientId,
  clientSecret as firebaseClientSecret,
} from 'firebase-tools/lib/api.js';

const PROJECT =
  process.env.FIREBASE_PROJECT_ID ||
  JSON.parse(await fs.readFile(path.resolve('.firebaserc'), 'utf8')).projects?.default;

if (!PROJECT) {
  throw new Error('Projet Firebase introuvable. Renseigne .firebaserc ou FIREBASE_PROJECT_ID.');
}

const CLIENT_ID = process.env.FIREBASE_CLIENT_ID || firebaseClientId();
const CLIENT_SECRET = process.env.FIREBASE_CLIENT_SECRET || firebaseClientSecret();
const CONFIG_PATH = path.join(os.homedir(), '.config', 'configstore', 'firebase-tools.json');

async function getAccessToken() {
  if (process.env.GOOGLE_OAUTH_ACCESS_TOKEN) {
    return process.env.GOOGLE_OAUTH_ACCESS_TOKEN;
  }

  let config;
  try {
    config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  } catch {
    throw new Error(
      'Connexion Firebase CLI introuvable. Lance `firebase login` avant `npm run firebase:deploy`.',
    );
  }

  const tokens = config.tokens || {};
  const expiresAt = Number(tokens.expires_at || 0);
  if (tokens.access_token && expiresAt > Date.now() + 60_000) {
    return tokens.access_token;
  }
  if (!tokens.refresh_token) {
    throw new Error('Jeton Firebase CLI expiré. Relance `firebase login`.');
  }

  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      refresh_token: tokens.refresh_token,
      grant_type: 'refresh_token',
    }),
  });
  const data = await response.json();
  if (!response.ok || !data.access_token) {
    throw new Error(
      `Impossible de rafraîchir la session Firebase CLI (${response.status}). Relance \`firebase login\`.`,
    );
  }

  // Évite de redemander un jeton aux prochains lancements du CLI.
  config.tokens = {
    ...tokens,
    access_token: data.access_token,
    expires_at: Date.now() + Number(data.expires_in || 3600) * 1000 - 60_000,
    token_type: data.token_type || tokens.token_type,
    scope: data.scope || tokens.scope,
  };
  await fs.writeFile(CONFIG_PATH, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
  return data.access_token;
}

const token = await getAccessToken();

async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = text;
  }
  if (!response.ok) {
    throw new Error(`${options.method || 'GET'} ${url} → ${response.status} ${JSON.stringify(data).slice(0, 800)}`);
  }
  return data;
}

async function deployRules() {
  const content = await fs.readFile('firestore.rules', 'utf8');
  const ruleset = await api(`https://firebaserules.googleapis.com/v1/projects/${PROJECT}/rulesets`, {
    method: 'POST',
    body: JSON.stringify({
      source: { files: [{ name: 'firestore.rules', content }] },
    }),
  });
  const releaseName = `projects/${PROJECT}/releases/cloud.firestore`;
  const release = await api(
    `https://firebaserules.googleapis.com/v1/projects/${PROJECT}/releases/cloud.firestore`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        release: { name: releaseName, rulesetName: ruleset.name },
      }),
    },
  ).catch(async (error) => {
    if (!String(error.message).includes('404')) throw error;
    return api(`https://firebaserules.googleapis.com/v1/projects/${PROJECT}/releases`, {
      method: 'POST',
      body: JSON.stringify({ name: releaseName, rulesetName: ruleset.name }),
    });
  });
  console.log(`✓ Règles déployées (${release.rulesetName.split('/').pop()}).`);
}

function indexSignature(index) {
  const fields = (index.fields || [])
    .filter((field) => field.fieldPath !== '__name__')
    .map((field) => `${field.fieldPath}:${field.order || 'ASCENDING'}`);
  return `${index.collectionGroup || ''}|${fields.join(',')}`;
}

function collectionGroupFromIndexName(name) {
  const match = name.match(/\/collectionGroups\/([^/]+)\/indexes\//);
  return match ? decodeURIComponent(match[1]) : '';
}

async function deployIndexes() {
  const spec = JSON.parse(await fs.readFile('firestore.indexes.json', 'utf8'));
  const wanted = (spec.indexes || []).filter((index) => (index.fields || []).length >= 2);
  const base = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)`;
  const existing = await api(`${base}/collectionGroups/-/indexes`);
  const existingSignatures = new Set(
    (existing.indexes || []).map((index) =>
      indexSignature({
        collectionGroup: collectionGroupFromIndexName(index.name),
        fields: index.fields,
      }),
    ),
  );

  const created = [];
  for (const index of wanted) {
    const signature = indexSignature(index);
    if (existingSignatures.has(signature)) continue;
    const operation = await api(
      `${base}/collectionGroups/${encodeURIComponent(index.collectionGroup)}/indexes`,
      {
        method: 'POST',
        body: JSON.stringify({
          queryScope: index.queryScope || 'COLLECTION',
          fields: index.fields,
        }),
      },
    );
    created.push({ signature, operation: operation.name });
    console.log(`  index en création : ${index.collectionGroup} (${indexSignature(index).split('|')[1]})`);
  }

  if (!created.length) {
    console.log('✓ Index Firestore déjà à jour.');
    return;
  }

  const deadline = Date.now() + 5 * 60_000;
  const pending = new Set(created.map((item) => item.operation));
  while (pending.size && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 5_000));
    const current = await api(`${base}/collectionGroups/-/indexes`);
    const ready = new Set(
      (current.indexes || [])
        .filter((index) => index.state === 'READY')
        .map((index) =>
          indexSignature({
            collectionGroup: collectionGroupFromIndexName(index.name),
            fields: index.fields,
          }),
        ),
    );
    for (const item of created) {
      if (pending.has(item.operation) && ready.has(item.signature)) {
        pending.delete(item.operation);
        console.log(`  index prêt : ${item.signature.split('|')[1]}`);
      }
    }
  }
  if (pending.size) {
    console.log(`⚠ ${pending.size} index encore en création ; vérifier la console Firestore.`);
  } else {
    console.log('✓ Index Firestore déployés.');
  }
}

console.log(`Déploiement Firestore sur ${PROJECT}…`);
await deployRules();
await deployIndexes();
console.log('Terminé.');
