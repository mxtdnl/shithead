// Anonymous sign-in on first need, with the display name on the auth profile (BUILD_PLAN.md §2).
import { signInAnonymously, updateProfile, type Auth } from 'firebase/auth';

export interface Player {
  uid: string;
  name: string;
}

/** Signs in anonymously if needed and keeps the profile's display name in step. */
export async function ensurePlayer(auth: Auth, name: string): Promise<Player> {
  await auth.authStateReady();
  const user = auth.currentUser ?? (await signInAnonymously(auth)).user;
  if (user.displayName !== name) {
    await updateProfile(user, { displayName: name });
  }
  return { uid: user.uid, name };
}
