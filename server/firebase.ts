import 'dotenv/config';
import admin from 'firebase-admin';

const useEmulators =
  process.env.USE_EMULATORS === 'true' ||
  (process.env.USE_EMULATORS !== 'false' && process.env.NODE_ENV !== 'production');

if (useEmulators) {
  process.env.FIRESTORE_EMULATOR_HOST =
    process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
  process.env.FIREBASE_AUTH_EMULATOR_HOST =
    process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
} else {
  // Do not let stale emulator variables redirect Admin SDK to local emulators.
  delete process.env.FIRESTORE_EMULATOR_HOST;
  delete process.env.FIREBASE_AUTH_EMULATOR_HOST;
}

const projectId = process.env.FIREBASE_PROJECT_ID || 'demo-vanguard';

if (!admin.apps.length) {
  admin.initializeApp({ projectId });
}

export const db = admin.firestore();
export const auth = admin.auth();
export const FieldValue = admin.firestore.FieldValue;
export const Timestamp = admin.firestore.Timestamp;
export { admin };
