import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

/**
 * MOCK authentication for navigation only. Member 4 replaces the inside of
 * this provider with Firebase Auth; screens should keep using `useAuth()`.
 */

import { MOCK_CAREGIVER_ID, MOCK_PATIENT_ID } from '@/services/mock/mockUsers';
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
  /** Placeholder for the caregiver-authentication step (Member 6's authenticateCaregiver()). */
  caregiverVerified: boolean;
  login: (role: UserRole) => void;
  logout: () => void;
  markCaregiverVerified: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<MockUser | null>(null);
  const [caregiverVerified, setCaregiverVerified] = useState(false);

  const login = useCallback((role: UserRole) => {
    setCaregiverVerified(false);
    // Signs in as one of the fake users in src/services/mock so the mock services return data.
    setUser(
      role === 'patient'
        ? { id: MOCK_PATIENT_ID, name: 'Ramesh Kumar', role }
        : { id: MOCK_CAREGIVER_ID, name: 'Priya Kumar', role },
    );
  }, []);

  const logout = useCallback(() => {
    setCaregiverVerified(false);
    setUser(null);
  }, []);

  const markCaregiverVerified = useCallback(() => setCaregiverVerified(true), []);

  const value = useMemo(
    () => ({
      user,
      role: user?.role ?? null,
      caregiverVerified,
      login,
      logout,
      markCaregiverVerified,
    }),
    [user, caregiverVerified, login, logout, markCaregiverVerified],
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
