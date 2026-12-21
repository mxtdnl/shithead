import { describe, expect, it } from 'vitest';
import { firebaseConfigured, missingFirebaseConfig, REQUIRED_FIREBASE_KEYS } from './config';

const full = Object.fromEntries(REQUIRED_FIREBASE_KEYS.map((k) => [k, 'value']));

describe('Firebase configuration check', () => {
  it('accepts the emulators without any project values', () => {
    expect(firebaseConfigured({ VITE_USE_EMULATORS: 'true' })).toBe(true);
  });

  it('accepts a complete web-app config', () => {
    expect(firebaseConfigured({ ...full, VITE_USE_EMULATORS: 'false' })).toBe(true);
  });

  it('names every missing or blank value', () => {
    expect(missingFirebaseConfig({})).toEqual([...REQUIRED_FIREBASE_KEYS]);
    expect(
      missingFirebaseConfig({
        ...full,
        VITE_FIREBASE_DATABASE_URL: ' ',
        VITE_FIREBASE_APP_ID: undefined,
      }),
    ).toEqual(['VITE_FIREBASE_DATABASE_URL', 'VITE_FIREBASE_APP_ID']);
    expect(firebaseConfigured({ ...full, VITE_FIREBASE_API_KEY: '' })).toBe(false);
  });
});
