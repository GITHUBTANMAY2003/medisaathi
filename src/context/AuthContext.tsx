import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

/**
 * MOCK authentication for navigation only. Member 4 replaces the inside of
 * this provider with Firebase Auth; screens should keep using `useAuth()`.
 */

import { getDemoUser } from '@/services/demoAuth';
import type { UserRole } from '@/types';

export type { UserRole };

export type MockUser = {
  id: string;
  name: string;
  role: UserRole;
};

type AuthContextValue = {
  user: MockUser | null;
  role: UserRole | null;
  /**
   * True after the caregiver passed the device check (Member 6's authenticateCaregiver()) in
   * this session. This only unlocks the screen: it is not authorisation. The caregiver must
   * still be signed in and linked to the patient.
   */
  caregiverVerified: boolean;
  login: (role: UserRole) => void;
  /** Signs out and locks the caregiver area. */
  logout: () => void;
  markCaregiverVerified: () => void;
  /** Locks the caregiver area again, for example after the app was in the background. */
  lockCaregiverArea: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<MockUser | null>(null);
  const [caregiverVerified, setCaregiverVerified] = useState(false);

  const login = useCallback((role: UserRole) => {
    setCaregiverVerified(false);
    // Signs in as a fake demo user so the mock services return data.
    const { id, name } = getDemoUser(role);
    setUser({ id, name, role });
  }, []);

  const logout = useCallback(() => {
    setCaregiverVerified(false);
    setUser(null);
  }, []);

  const markCaregiverVerified = useCallback(() => setCaregiverVerified(true), []);
  const lockCaregiverArea = useCallback(() => setCaregiverVerified(false), []);

  const value = useMemo(
    () => ({
      user,
      role: user?.role ?? null,
      caregiverVerified,
      login,
      logout,
      markCaregiverVerified,
      lockCaregiverArea,
    }),
    [user, caregiverVerified, login, logout, markCaregiverVerified, lockCaregiverArea],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return context;
}
