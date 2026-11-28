/**
 * Firebase Authentication calls. Owner: Member 4.
 * Screens and context use these functions; only src/services touches Firebase.
 */
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';

import { getFirebaseAuth } from './firebase';

export type AuthUser = { uid: string; email: string | null };

const toUser = (u: { uid: string; email: string | null }): AuthUser => ({
  uid: u.uid,
  email: u.email,
});

export function onAuthUserChanged(callback: (user: AuthUser | null) => void): () => void {
  return onAuthStateChanged(getFirebaseAuth(), (u) => callback(u ? toUser(u) : null));
}

export function currentAuthUser(): AuthUser | null {
  const u = getFirebaseAuth().currentUser;
  return u ? toUser(u) : null;
}

export async function signInWithEmail(email: string, password: string): Promise<AuthUser> {
  const cred = await signInWithEmailAndPassword(getFirebaseAuth(), email.trim(), password);
  return toUser(cred.user);
}

export async function signUpWithEmail(email: string, password: string): Promise<AuthUser> {
  const cred = await createUserWithEmailAndPassword(getFirebaseAuth(), email.trim(), password);
  return toUser(cred.user);
}

export async function signOutUser(): Promise<void> {
  await signOut(getFirebaseAuth());
}
