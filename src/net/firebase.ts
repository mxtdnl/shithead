// Firebase initialisation (BUILD_PLAN.md §2, §3.1). Everything that imports this module
// pulls in the Firebase SDK, so only lazily loaded routes import src/net.
import {
  getApp,
  getApps,
  initializeApp,
  type FirebaseApp,
  type FirebaseOptions,
} from 'firebase/app';
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth';
import { connectDatabaseEmulator, getDatabase, type Database } from 'firebase/database';
import { FirebaseNotConfiguredError, missingFirebaseConfig } from './config';

export const EMULATOR_PROJECT = 'demo-shithead';
export const EMULATOR_HOST = '127.0.0.1';
export const AUTH_EMULATOR_PORT = 9099;
export const DATABASE_EMULATOR_PORT = 9000;

export interface Firebase {
  app: FirebaseApp;
  auth: Auth;
  db: Database;
  emulated: boolean;
}

type Env = Record<string, string | boolean | undefined>;

/** Firebase options from the VITE_FIREBASE_* variables, or the demo project under the emulators. */
export function firebaseOptions(env: Env): { options: FirebaseOptions; emulated: boolean } {
  if (env.VITE_USE_EMULATORS === 'true') {
    return {
      emulated: true,
      options: {
        projectId: EMULATOR_PROJECT,
        apiKey: 'demo-api-key',
        authDomain: `${EMULATOR_PROJECT}.firebaseapp.com`,
        databaseURL: `https://${EMULATOR_PROJECT}-default-rtdb.firebaseio.com`,
        appId: 'demo-app',
      },
    };
  }
  const str = (key: string) => (typeof env[key] === 'string' ? (env[key] as string) : undefined);
  return {
    emulated: false,
    options: {
      apiKey: str('VITE_FIREBASE_API_KEY'),
      authDomain: str('VITE_FIREBASE_AUTH_DOMAIN'),
      databaseURL: str('VITE_FIREBASE_DATABASE_URL'),
      projectId: str('VITE_FIREBASE_PROJECT_ID'),
      appId: str('VITE_FIREBASE_APP_ID'),
    },
  };
}

let instance: Firebase | null = null;

/** The app's Firebase instance, created on first use. Throws when no project is configured. */
export function getFirebase(): Firebase {
  if (instance) return instance;
  const missing = missingFirebaseConfig(import.meta.env as Env);
  if (missing.length > 0) throw new FirebaseNotConfiguredError(missing);
  const { options, emulated } = firebaseOptions(import.meta.env as Env);
  const app = getApps().length > 0 ? getApp() : initializeApp(options);
  const auth = getAuth(app);
  const db = getDatabase(app);
  if (emulated) {
    connectAuthEmulator(auth, `http://${EMULATOR_HOST}:${AUTH_EMULATOR_PORT}`, {
      disableWarnings: true,
    });
    connectDatabaseEmulator(db, EMULATOR_HOST, DATABASE_EMULATOR_PORT);
  }
  instance = { app, auth, db, emulated };
  return instance;
}
