import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { useAuth } from '@/context/AuthContext';
import {
  clearOfflineCache,
  getPendingSyncRecords,
  initializeOfflineDatabase,
  setActiveOfflineUserId,
  syncPendingRecords,
  type SyncResult,
} from '@/services/offlineService';

export type UseNetworkStatusOptions = {
  /** Automatically sync pending offline doses when connectivity returns (default: true). */
  autoSyncOnReconnect?: boolean;
};

export type UseNetworkStatusResult = {
  isOnline: boolean;
  isOffline: boolean;
  isChecking: boolean;
  connectionType: string;
  isInternetReachable: boolean | null;
  pendingSyncCount: number;
  isSyncing: boolean;
  lastSyncedAt: string | null;
  syncError: string | null;
  refresh: () => Promise<boolean>;
  syncNow: () => Promise<SyncResult | null>;
};

function computeIsOnline(state: NetInfoState): boolean {
  if (state.isConnected === false) {
    return false;
  }
  if (state.isInternetReachable === false) {
    return false;
  }
  return Boolean(state.isConnected);
}

/**
 * Tracks network connectivity and pending offline dose sync state. Owner: Member 6.
 * Automatically syncs queued records when connectivity returns for an authenticated user,
 * and clears cached records on explicit logout.
 */
export function useNetworkStatus(options: UseNetworkStatusOptions = {}): UseNetworkStatusResult {
  const { autoSyncOnReconnect = true } = options;
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const [isOnline, setIsOnline] = useState(true);
  const [isChecking, setIsChecking] = useState(true);
  const [connectionType, setConnectionType] = useState('unknown');
  const [isInternetReachable, setIsInternetReachable] = useState<boolean | null>(null);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const previousUserIdRef = useRef<string | null>(null);
  const wasOfflineRef = useRef(false);
  const userIdRef = useRef<string | null>(userId);
  const autoSyncRef = useRef(autoSyncOnReconnect);

  useEffect(() => {
    autoSyncRef.current = autoSyncOnReconnect;
  }, [autoSyncOnReconnect]);

  const refreshPendingCount = useCallback(async (targetUserId: string | null) => {
    if (!targetUserId) {
      if (mountedRef.current) {
        setPendingSyncCount(0);
      }
      return 0;
    }
    const pending = await getPendingSyncRecords(targetUserId);
    if (mountedRef.current) {
      setPendingSyncCount(pending.length);
    }
    return pending.length;
  }, []);

  const runSync = useCallback(async (force = false): Promise<SyncResult | null> => {
    const targetUserId = userIdRef.current;
    if (!targetUserId) {
      return null;
    }
    if (mountedRef.current) {
      setIsSyncing(true);
      setSyncError(null);
    }

    try {
      const result = await syncPendingRecords(targetUserId, { force });
      if (mountedRef.current) {
        setPendingSyncCount(result.remainingPendingCount);
        if (result.success && result.syncedCount > 0) {
          setLastSyncedAt(new Date().toISOString());
        }
        if (!result.success && result.errors.length > 0) {
          setSyncError(result.errors[0] ?? 'Synchronization failed.');
        }
      }
      return result;
    } finally {
      if (mountedRef.current) {
        setIsSyncing(false);
      }
    }
  }, []);

  // Sync user scope and clear previous user's cache on explicit logout.
  useEffect(() => {
    const previousUserId = previousUserIdRef.current;
    previousUserIdRef.current = userId;
    userIdRef.current = userId;
    setActiveOfflineUserId(userId);

    if (previousUserId && !userId) {
      void clearOfflineCache(previousUserId).then(() => {
        if (mountedRef.current) {
          setPendingSyncCount(0);
          setSyncError(null);
          setLastSyncedAt(null);
        }
      });
      return;
    }

    if (userId) {
      void initializeOfflineDatabase().then(() => refreshPendingCount(userId));
    }
  }, [refreshPendingCount, userId]);

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;

    if (Platform.OS === 'web' && typeof window === 'undefined') {
      return () => {
        cancelled = true;
        mountedRef.current = false;
      };
    }

    const applyNetworkState = (state: NetInfoState) => {
      if (cancelled || !mountedRef.current) {
        return;
      }
      const nextOnline = computeIsOnline(state);
      const reconnected = wasOfflineRef.current && nextOnline;
      wasOfflineRef.current = !nextOnline;

      setIsOnline(nextOnline);
      setIsChecking(false);
      setConnectionType(state.type);
      setIsInternetReachable(state.isInternetReachable);

      if (reconnected && autoSyncRef.current && userIdRef.current) {
        void runSync(true);
      }
    };

    void initializeOfflineDatabase().then(() => {
      if (!cancelled && userIdRef.current) {
        void refreshPendingCount(userIdRef.current);
      }
    });

    NetInfo.fetch()
      .then(applyNetworkState)
      .catch(() => {
        if (!cancelled && mountedRef.current) {
          setIsChecking(false);
        }
      });

    const unsubscribe = NetInfo.addEventListener(applyNetworkState);

    return () => {
      cancelled = true;
      mountedRef.current = false;
      unsubscribe();
    };
  }, [refreshPendingCount, runSync]);

  const refresh = useCallback(async (): Promise<boolean> => {
    if (Platform.OS === 'web' && typeof window === 'undefined') {
      return true;
    }
    const state = await NetInfo.fetch();
    const nextOnline = computeIsOnline(state);
    if (mountedRef.current) {
      wasOfflineRef.current = !nextOnline;
      setIsOnline(nextOnline);
      setConnectionType(state.type);
      setIsInternetReachable(state.isInternetReachable);
      await refreshPendingCount(userIdRef.current);
    }
    return nextOnline;
  }, [refreshPendingCount]);

  const syncNow = useCallback(async (): Promise<SyncResult | null> => {
    const currentlyOnline = await refresh();
    if (!currentlyOnline) {
      if (mountedRef.current) {
        setSyncError('You are still offline. Changes will sync when internet returns.');
      }
      return null;
    }
    return runSync(true);
  }, [refresh, runSync]);

  return {
    isOnline,
    isOffline: !isOnline,
    isChecking,
    connectionType,
    isInternetReachable,
    pendingSyncCount,
    isSyncing,
    lastSyncedAt,
    syncError,
    refresh,
    syncNow,
  };
}
