/**
 * User profiles. Owner: Member 4.
 * MOCK: reads/writes the in-memory store in ./mock until Firebase is ready.
 * Keep these function names and signatures (handbook Part 3).
 */
import type { UserProfile } from '@/types';

import { clone, mockDb, mockDelay, mockId } from './mock/mockDb';

/**
 * Owner: Member 4. Creates the signed-in person's profile after sign-up.
 * @returns the saved profile with its new id.
 */
export async function createUserProfile(profile: Omit<UserProfile, 'id'>): Promise<UserProfile> {
  await mockDelay();
  const user: UserProfile = { ...profile, id: mockId('user') };
  mockDb.users.push(user);
  return clone(user);
}

/**
 * Owner: Member 4. Loads one user's profile.
 * @returns the profile, or null if no user has this id.
 */
export async function getUserProfile(userId: string): Promise<UserProfile | null> {
  await mockDelay();
  const user = mockDb.users.find((u) => u.id === userId);
  return user ? clone(user) : null;
}
