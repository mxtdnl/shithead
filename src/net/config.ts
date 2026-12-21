// Whether this build can reach Firebase at all. No Firebase imports here: screens check it
// before loading the SDK, so a build without a project shows a message instead of crashing.

type Env = Record<string, string | boolean | undefined>;

/** The web-app config values a real project needs (README.md › Deployment). */
export const REQUIRED_FIREBASE_KEYS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_DATABASE_URL',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_APP_ID',
] as const;

/** The VITE_FIREBASE_* values that are missing or blank; none under the emulators. */
export function missingFirebaseConfig(env: Env): string[] {
  if (env.VITE_USE_EMULATORS === 'true') return [];
  return REQUIRED_FIREBASE_KEYS.filter((key) => {
    const value = env[key];
    return typeof value !== 'string' || value.trim() === '';
  });
}

/** True when live tables can work: the emulators, or a complete Firebase web-app config. */
export function firebaseConfigured(env: Env = import.meta.env as Env): boolean {
  return missingFirebaseConfig(env).length === 0;
}

export class FirebaseNotConfiguredError extends Error {
  constructor(missing: readonly string[]) {
    super(`Firebase is not configured: set ${missing.join(', ')} (see .env.example).`);
    this.name = 'FirebaseNotConfiguredError';
  }
}
