/**
 * User profiles. Owner: Member 4. Backed by the Express API (/auth/*).
 */
import type { UserProfile, UserRole } from '@/types';

import { ApiError, apiRequest } from './api';

type ApiProfile = { id: string; name: string; role: UserRole; language?: string };

function toProfile(p: ApiProfile): UserProfile {
  return { id: p.id, name: p.name, role: p.role, ...(p.language ? { language: p.language } : {}) };
}

/**
 * Creates the signed-in person's profile after sign-up (POST /auth/register).
 * The id always comes from the Firebase token on the server.
 */
export async function createUserProfile(profile: Omit<UserProfile, 'id'>): Promise<UserProfile> {
  const body: Record<string, string> = { name: profile.name.trim(), role: profile.role };
  if (profile.language) body.language = profile.language;
  return toProfile(await apiRequest<ApiProfile>('/auth/register', { method: 'POST', body }));
}

/** The signed-in person's own profile, or null if they have not registered yet. */
export async function getMyProfile(): Promise<UserProfile | null> {
  try {
    return toProfile(await apiRequest<ApiProfile>('/auth/me'));
  } catch (err) {
    if (err instanceof ApiError && err.code === 'PROFILE_NOT_FOUND') return null;
    throw err;
  }
}

/** Loads a profile. Only the signed-in user's own profile is available from the API. */
export async function getUserProfile(userId: string): Promise<UserProfile | null> {
  const me = await getMyProfile();
  return me && me.id === userId ? me : null;
}

export async function updateMyProfile(changes: { name?: string; language?: string }) {
  return toProfile(await apiRequest<ApiProfile>('/auth/me', { method: 'PATCH', body: changes }));
}
