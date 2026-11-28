/**
 * Authentication: Firebase Auth (emulator by default) + the backend profile (/auth/me).
 * Screens keep using `useAuth()`.
 *
 * status:
 *  - loading       Firebase is restoring the session / loading the profile
 *  - signedOut     nobody is signed in
 *  - needsProfile  signed in to Firebase but not registered with the backend yet
 *  - ready         signed in and registered; `user` and `role` are set
 *  - error         the backend could not be reached while loading the profile
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { FIREBASE_AUTH_EMULATOR_URL, FIREBASE_USE_EMULATOR } from '@/constants/config';
import { ApiError, errorMessage } from '@/services/api';
import {
  currentAuthUser,
  onAuthUserChanged,
  signInWithEmail,
  signOutUser,
  signUpWithEmail,
  type AuthUser as FirebaseUser,
} from '@/services/authService';
import { createUserProfile, getMyProfile } from '@/services/userService';
import type { UserRole } from '@/types';

export type { UserRole };

export type AppUser = {
  id: string;
  name: string;
  role: UserRole;
  email?: string;
};

/** Kept for older imports. */
export type MockUser = AppUser;

export type AuthStatus = 'loading' | 'signedOut' | 'needsProfile' | 'ready' | 'error';

type SignUpInput = { email: string; password: string; name: string; role: UserRole };

type AuthContextValue = {
  status: AuthStatus;
  user: AppUser | null;
  role: UserRole | null;
  email: string | null;
  errorText: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (input: SignUpInput) => Promise<void>;
  /** For a Firebase user without a backend profile yet. */
  completeProfile: (name: string, role: UserRole) => Promise<void>;
  /** One-tap demo login: signs in, or creates the account the first time. */
  demoLogin: (role: UserRole) => Promise<void>;
  reloadProfile: () => Promise<void>;
  /**
   * True after the caregiver passed the device check (Member 6's authenticateCaregiver()) in
   * this session. This only unlocks the screen: it is not authorisation.
   */
  caregiverVerified: boolean;
  /** Signs out and locks the caregiver area. */
  logout: () => void;
  markCaregiverVerified: () => void;
  lockCaregiverArea: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export const DEMO_ACCOUNTS: Record<UserRole, { email: string; password: string; name: string }> = {
  patient: { email: 'ramesh@demo.medisaathi.app', password: 'demo1234', name: 'Ramesh Sharma' },
  caregiver: { email: 'priya@demo.medisaathi.app', password: 'demo1234', name: 'Priya Sharma' },
};

/** Plain-language Firebase Auth errors. */
export function authErrorText(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/invalid-email':
      return 'That email address does not look right.';
    case 'auth/missing-password':
      return 'Please enter your password.';
    case 'auth/weak-password':
      return 'Use a password with at least 6 characters.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Sign in instead.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-login-credentials':
      return 'Email or password is not correct.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a minute and try again.';
    case 'auth/network-request-failed':
      return FIREBASE_USE_EMULATOR
        ? `Cannot reach the Firebase Auth emulator at ${FIREBASE_AUTH_EMULATOR_URL}. Start it with "npm run emulators" in the server folder.`
        : 'No internet connection. Please try again.';
    default:
      return errorMessage(err);
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<AppUser | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [caregiverVerified, setCaregiverVerified] = useState(false);
  /** While sign-up is registering the profile, the auth listener must not overwrite the state. */
  const registering = useRef(false);
  /** Bumped by every register; a profile load that started before it is stale and dropped. */
  const version = useRef(0);

  const loadProfile = useCallback(async (fbUser: FirebaseUser) => {
    setEmail(fbUser.email);
    const started = version.current;
    const stale = () => registering.current || version.current !== started;
    try {
      const profile = await getMyProfile();
      if (stale()) return;
      if (profile) {
        setUser({ ...profile, ...(fbUser.email ? { email: fbUser.email } : {}) });
        setStatus('ready');
      } else {
        setUser(null);
        setStatus('needsProfile');
      }
      setErrorText(null);
    } catch (err) {
      if (stale()) return;
      setUser(null);
      // An old browser session from a previous emulator run: sign out and start fresh.
      if (err instanceof ApiError && err.status === 401) {
        void signOutUser();
        setStatus('signedOut');
        return;
      }
      setErrorText(errorMessage(err));
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    return onAuthUserChanged((fbUser) => {
      setCaregiverVerified(false);
      if (!fbUser) {
        setUser(null);
        setEmail(null);
        setStatus('signedOut');
        return;
      }
      if (!registering.current) setStatus('loading');
      void loadProfile(fbUser);
    });
  }, [loadProfile]);

  const register = useCallback(async (fbUser: FirebaseUser, name: string, role: UserRole) => {
    const profile = await createUserProfile({ name, role });
    version.current += 1;
    setUser({ ...profile, ...(fbUser.email ? { email: fbUser.email } : {}) });
    setErrorText(null);
    setStatus('ready');
  }, []);

  const signIn = useCallback(async (mail: string, password: string) => {
    try {
      await signInWithEmail(mail, password);
    } catch (err) {
      throw new Error(authErrorText(err));
    }
  }, []);

  const signUp = useCallback(
    async ({ email: mail, password, name, role }: SignUpInput) => {
      registering.current = true;
      try {
        let fbUser: FirebaseUser;
        try {
          fbUser = await signUpWithEmail(mail, password);
        } catch (err) {
          throw new Error(authErrorText(err));
        }
        try {
          await register(fbUser, name, role);
        } catch (err) {
          setStatus('needsProfile');
          throw new Error(errorMessage(err));
        }
      } finally {
        registering.current = false;
      }
    },
    [register],
  );

  const completeProfile = useCallback(
    async (name: string, role: UserRole) => {
      const fbUser = currentAuthUser();
      if (!fbUser) throw new Error('Please sign in again.');
      registering.current = true;
      try {
        await register(fbUser, name, role);
      } finally {
        registering.current = false;
      }
    },
    [register],
  );

  const demoLogin = useCallback(
    async (role: UserRole) => {
      const demo = DEMO_ACCOUNTS[role];
      try {
        await signInWithEmail(demo.email, demo.password);
        // Signed in, but the profile may be missing (for example the Firestore emulator was reset).
        const existing = await getMyProfile();
        if (!existing) await completeProfile(demo.name, role);
        return;
      } catch (err) {
        const code = (err as { code?: string })?.code ?? '';
        const notFound = [
          'auth/user-not-found',
          'auth/invalid-credential',
          'auth/invalid-login-credentials',
        ].includes(code);
        if (!notFound) throw new Error(authErrorText(err));
      }
      await signUp({ ...demo, role });
    },
    [signUp, completeProfile],
  );

  const reloadProfile = useCallback(async () => {
    const fbUser = currentAuthUser();
    if (!fbUser) {
      setStatus('signedOut');
      return;
    }
    setStatus('loading');
    await loadProfile(fbUser);
  }, [loadProfile]);

  const logout = useCallback(() => {
    setCaregiverVerified(false);
    setUser(null);
    void signOutUser();
  }, []);

  const markCaregiverVerified = useCallback(() => setCaregiverVerified(true), []);
  const lockCaregiverArea = useCallback(() => setCaregiverVerified(false), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user: status === 'ready' ? user : null,
      role: status === 'ready' ? (user?.role ?? null) : null,
      email,
      errorText,
      signIn,
      signUp,
      completeProfile,
      demoLogin,
      reloadProfile,
      caregiverVerified,
      logout,
      markCaregiverVerified,
      lockCaregiverArea,
    }),
    [
      status,
      user,
      email,
      errorText,
      signIn,
      signUp,
      completeProfile,
      demoLogin,
      reloadProfile,
      caregiverVerified,
      logout,
      markCaregiverVerified,
      lockCaregiverArea,
    ],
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
