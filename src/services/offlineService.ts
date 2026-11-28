/**
 * Offline SQLite cache and dose confirmation sync queue. Owner: Member 6.
 * Uses expo-sqlite as local persistence while keeping Firebase/backend (via Member 4's
 * shared services) as the authoritative source of truth.
 * Never hardcodes user IDs and isolates cached records strictly by userId.
 * Keep the saveOfflineDose(dose: Omit<DoseLog, 'id'>) signature (handbook Part 3).
 */
import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';

import { getDoseHistory, logDose } from '@/services/doseService';
import { getMedicines } from '@/services/medicineService';
import { getUserProfile } from '@/services/userService';
import type { DoseLog, DoseStatus, Medicine, UserProfile, UserRole } from '@/types';

const OFFLINE_DB_NAME = 'medisaathi_offline.db';
const RETRY_COOLDOWN_MS = 10_000;

export type SyncStatus = 'PENDING' | 'SYNCED';

export type OfflineDoseResult = {
  success: boolean;
  /** Deterministic local id for the queued dose, used to prevent duplicate sync records. */
  localId: string;
  /** True until the dose has been synced to the server. */
  pendingSync: boolean;
  error?: string;
};

export interface PendingDoseRecord extends DoseLog {
  syncStatus: SyncStatus;
  remoteId?: string;
  createdAt: string;
}

export type CachedScheduleEntry = {
  medicine: Medicine;
  scheduledTime: string;
  doseLog?: PendingDoseRecord;
};

export type SyncResult = {
  success: boolean;
  syncedCount: number;
  failedCount: number;
  remainingPendingCount: number;
  skippedReason?: string;
  errors: string[];
};

export type RefreshCacheResult = {
  success: boolean;
  fromCache: boolean;
  medicines: Medicine[];
  doseLogs: PendingDoseRecord[];
  profile: UserProfile | null;
  error?: string;
};

type MedicineRow = {
  id: string;
  userId: string;
  name: string;
  dosage: string;
  frequency: string;
  prescribedTimes: string;
  stock: number | null;
  refillThreshold: number | null;
  instructions: string | null;
  active: number;
  updatedAt: string;
};

type DoseLogRow = {
  id: string;
  userId: string;
  medicineId: string;
  scheduledTime: string;
  status: string;
  takenAt: string | null;
  syncStatus: string;
  remoteId: string | null;
  createdAt: string;
};

type ProfileRow = {
  id: string;
  name: string;
  age: number | null;
  role: string;
  language: string | null;
  updatedAt: string;
};

let dbPromise: Promise<SQLiteDatabase | null> | null = null;
let syncInFlightPromise: Promise<SyncResult> | null = null;
let lastFailedSyncAt = 0;
let activeOfflineUserId: string | null = null;

function isSQLiteSupported(): boolean {
  return Platform.OS === 'android' || Platform.OS === 'ios';
}

function formatError(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

function encodeIdSegment(value: string): string {
  return encodeURIComponent(value.trim());
}

/**
 * Generates a deterministic id for a `(userId, medicineId, scheduledTime)` dose event
 * so repeated offline taps or sync retries never create duplicate records.
 */
export function buildOfflineDoseId(
  dose: Pick<DoseLog, 'userId' | 'medicineId' | 'scheduledTime'>,
): string {
  return `offline-dose:${encodeIdSegment(dose.userId)}:${encodeIdSegment(dose.medicineId)}:${encodeIdSegment(dose.scheduledTime)}`;
}

/**
 * Tracks the currently authenticated user's id for background sync calls.
 * Cleared on logout so no unknown user can trigger sync.
 */
export function setActiveOfflineUserId(userId: string | null): void {
  activeOfflineUserId = userId && userId.trim().length > 0 ? userId.trim() : null;
  if (!activeOfflineUserId) {
    lastFailedSyncAt = 0;
  }
}

function parsePrescribedTimes(rawJson: string): string[] {
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === 'string');
    }
    return [];
  } catch {
    return [];
  }
}

function normalizeDoseStatus(value: string): DoseStatus {
  if (value === 'TAKEN' || value === 'MISSED' || value === 'SKIPPED') {
    return value;
  }
  return 'PENDING';
}

function normalizeUserRole(value: string): UserRole {
  return value === 'caregiver' ? 'caregiver' : 'patient';
}

function mapMedicineRow(row: MedicineRow): Medicine {
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    dosage: row.dosage,
    frequency: row.frequency,
    prescribedTimes: parsePrescribedTimes(row.prescribedTimes),
    stock: row.stock ?? undefined,
    refillThreshold: row.refillThreshold ?? undefined,
    instructions: row.instructions ?? undefined,
    active: row.active === 1,
  };
}

function mapDoseLogRow(row: DoseLogRow): PendingDoseRecord {
  return {
    id: row.id,
    userId: row.userId,
    medicineId: row.medicineId,
    scheduledTime: row.scheduledTime,
    status: normalizeDoseStatus(row.status),
    takenAt: row.takenAt ?? undefined,
    syncStatus: row.syncStatus === 'SYNCED' ? 'SYNCED' : 'PENDING',
    remoteId: row.remoteId ?? undefined,
    createdAt: row.createdAt,
  };
}

async function getDatabase(): Promise<SQLiteDatabase | null> {
  if (!isSQLiteSupported()) {
    return null;
  }

  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await openDatabaseAsync(OFFLINE_DB_NAME);
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS patient_profiles (
          id TEXT PRIMARY KEY NOT NULL,
          name TEXT NOT NULL,
          age INTEGER,
          role TEXT NOT NULL,
          language TEXT,
          updatedAt TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS medicines (
          id TEXT PRIMARY KEY NOT NULL,
          userId TEXT NOT NULL,
          name TEXT NOT NULL,
          dosage TEXT NOT NULL,
          frequency TEXT NOT NULL,
          prescribedTimes TEXT NOT NULL,
          stock INTEGER,
          refillThreshold INTEGER,
          instructions TEXT,
          active INTEGER NOT NULL,
          updatedAt TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_medicines_userId ON medicines (userId);
        CREATE TABLE IF NOT EXISTS dose_logs (
          id TEXT PRIMARY KEY NOT NULL,
          userId TEXT NOT NULL,
          medicineId TEXT NOT NULL,
          scheduledTime TEXT NOT NULL,
          status TEXT NOT NULL,
          takenAt TEXT,
          syncStatus TEXT NOT NULL,
          remoteId TEXT,
          createdAt TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_dose_logs_user_sync ON dose_logs (userId, syncStatus);
        CREATE INDEX IF NOT EXISTS idx_dose_logs_slot ON dose_logs (userId, medicineId, scheduledTime);
      `);
      return db;
    })().catch(() => {
      dbPromise = null;
      return null;
    });
  }

  return dbPromise;
}

/**
 * Safely opens the local SQLite database and creates offline tables if missing.
 */
export async function initializeOfflineDatabase(): Promise<boolean> {
  const db = await getDatabase();
  return db !== null;
}

/**
 * Caches the authenticated patient's profile locally.
 */
export async function cachePatientProfile(profile: UserProfile): Promise<void> {
  const db = await getDatabase();
  if (!db || !profile.id) {
    return;
  }

  await db.runAsync(
    `INSERT OR REPLACE INTO patient_profiles (id, name, age, role, language, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      profile.id,
      profile.name,
      profile.age ?? null,
      profile.role,
      profile.language ?? null,
      new Date().toISOString(),
    ],
  );
}

/**
 * Reads the cached profile for a single authenticated user.
 */
export async function getCachedPatientProfile(userId: string): Promise<UserProfile | null> {
  if (!userId) {
    return null;
  }
  const db = await getDatabase();
  if (!db) {
    return null;
  }

  const row = await db.getFirstAsync<ProfileRow>(
    `SELECT id, name, age, role, language, updatedAt FROM patient_profiles WHERE id = ?`,
    [userId],
  );
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    name: row.name,
    age: row.age ?? undefined,
    role: normalizeUserRole(row.role),
    language: row.language ?? undefined,
  };
}

/**
 * Replaces the cached medicine list for the owning user(s) with the latest
 * authoritative server snapshot (server wins for medicine definitions).
 */
export async function cacheMedicines(medicines: Medicine[], userId?: string): Promise<void> {
  const db = await getDatabase();
  if (!db) {
    return;
  }

  const userIds = new Set<string>();
  if (userId) {
    userIds.add(userId);
  }
  for (const med of medicines) {
    if (med.userId) {
      userIds.add(med.userId);
    }
  }
  if (userIds.size === 0) {
    return;
  }

  const updatedAt = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    for (const targetUserId of userIds) {
      await db.runAsync(`DELETE FROM medicines WHERE userId = ?`, [targetUserId]);
    }
    for (const med of medicines) {
      await db.runAsync(
        `INSERT OR REPLACE INTO medicines
         (id, userId, name, dosage, frequency, prescribedTimes, stock, refillThreshold, instructions, active, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          med.id,
          med.userId,
          med.name,
          med.dosage,
          med.frequency,
          JSON.stringify(med.prescribedTimes),
          med.stock ?? null,
          med.refillThreshold ?? null,
          med.instructions ?? null,
          med.active ? 1 : 0,
          updatedAt,
        ],
      );
    }
  });
}

/**
 * Reads cached active medicines strictly scoped to `userId`.
 */
export async function getCachedMedicines(userId: string): Promise<Medicine[]> {
  if (!userId) {
    return [];
  }
  const db = await getDatabase();
  if (!db) {
    return [];
  }

  const rows = await db.getAllAsync<MedicineRow>(
    `SELECT id, userId, name, dosage, frequency, prescribedTimes, stock, refillThreshold, instructions, active, updatedAt
     FROM medicines
     WHERE userId = ? AND active = 1
     ORDER BY rowid ASC`,
    [userId],
  );
  return rows.map(mapMedicineRow);
}

/**
 * Caches dose logs from the backend while protecting unsynced local confirmations
 * (`syncStatus = 'PENDING'`) from being overwritten by stale server state.
 */
export async function cacheDoseLogs(logs: DoseLog[]): Promise<void> {
  if (logs.length === 0) {
    return;
  }
  const db = await getDatabase();
  if (!db) {
    return;
  }

  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    for (const log of logs) {
      if (!log.userId || !log.medicineId || !log.scheduledTime) {
        continue;
      }

      const existingPending = await db.getFirstAsync<{ id: string; status: string }>(
        `SELECT id, status FROM dose_logs
         WHERE userId = ? AND medicineId = ? AND scheduledTime = ? AND syncStatus = 'PENDING'`,
        [log.userId, log.medicineId, log.scheduledTime],
      );

      // MVP conflict rule: do not overwrite an un-synced local confirmation with stale server PENDING data.
      if (existingPending && log.status === 'PENDING') {
        continue;
      }

      if (existingPending && log.status === existingPending.status) {
        await db.runAsync(
          `UPDATE dose_logs SET syncStatus = 'SYNCED', remoteId = ?, takenAt = COALESCE(?, takenAt) WHERE id = ?`,
          [log.id, log.takenAt ?? null, existingPending.id],
        );
        continue;
      }

      if (!existingPending) {
        await db.runAsync(
          `INSERT OR REPLACE INTO dose_logs
           (id, userId, medicineId, scheduledTime, status, takenAt, syncStatus, remoteId, createdAt)
           VALUES (?, ?, ?, ?, ?, ?, 'SYNCED', ?, ?)`,
          [
            log.id,
            log.userId,
            log.medicineId,
            log.scheduledTime,
            log.status,
            log.takenAt ?? null,
            log.id,
            now,
          ],
        );
      }
    }
  });
}

/**
 * Reads cached + pending-sync dose logs strictly scoped to `userId`, ordered oldest first.
 */
export async function getCachedDoseLogs(userId: string): Promise<PendingDoseRecord[]> {
  if (!userId) {
    return [];
  }
  const db = await getDatabase();
  if (!db) {
    return [];
  }

  const rows = await db.getAllAsync<DoseLogRow>(
    `SELECT id, userId, medicineId, scheduledTime, status, takenAt, syncStatus, remoteId, createdAt
     FROM dose_logs
     WHERE userId = ?
     ORDER BY scheduledTime ASC, createdAt ASC`,
    [userId],
  );
  return rows.map(mapDoseLogRow);
}

/**
 * Builds today's offline schedule by combining cached active medicines with
 * today's cached/pending dose logs for `userId`.
 */
export async function getTodaysCachedSchedule(
  userId: string,
  referenceDate: Date = new Date(),
): Promise<CachedScheduleEntry[]> {
  if (!userId) {
    return [];
  }
  const [medicines, logs] = await Promise.all([
    getCachedMedicines(userId),
    getCachedDoseLogs(userId),
  ]);

  const dayStart = new Date(referenceDate);
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(dayStart);
  dayEnd.setDate(dayEnd.getDate() + 1);

  const todaysLogs = logs.filter((log) => {
    const time = new Date(log.scheduledTime).getTime();
    return !Number.isNaN(time) && time >= dayStart.getTime() && time < dayEnd.getTime();
  });

  const entries: CachedScheduleEntry[] = [];
  for (const medicine of medicines) {
    for (const prescribedTime of medicine.prescribedTimes) {
      const matchedLog = todaysLogs.find((log) => {
        if (log.medicineId !== medicine.id) {
          return false;
        }
        const dt = new Date(log.scheduledTime);
        const hhmm = `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
        return hhmm === prescribedTime.trim() || log.scheduledTime.includes(prescribedTime.trim());
      });
      entries.push({
        medicine,
        scheduledTime: prescribedTime,
        doseLog: matchedLog,
      });
    }
  }
  return entries;
}

/**
 * Owner: Member 6. Saves a dose confirmation locally in SQLite with a deterministic
 * `localId` and `syncStatus = 'PENDING'` so UI displays immediately while offline.
 */
export async function saveOfflineDose(dose: Omit<DoseLog, 'id'>): Promise<OfflineDoseResult> {
  if (!dose.userId?.trim() || !dose.medicineId?.trim() || !dose.scheduledTime?.trim()) {
    return {
      success: false,
      localId: '',
      pendingSync: false,
      error:
        'Cannot save offline dose without an authenticated userId, medicineId, and scheduledTime.',
    };
  }

  const localId = buildOfflineDoseId(dose);
  const db = await getDatabase();
  if (!db) {
    return {
      success: false,
      localId,
      pendingSync: false,
      error: 'Offline SQLite storage is only available on Android and iOS devices.',
    };
  }

  try {
    const existing = await db.getFirstAsync<DoseLogRow>(
      `SELECT id, userId, medicineId, scheduledTime, status, takenAt, syncStatus, remoteId, createdAt
       FROM dose_logs
       WHERE id = ? OR (userId = ? AND medicineId = ? AND scheduledTime = ?)`,
      [localId, dose.userId, dose.medicineId, dose.scheduledTime],
    );

    if (existing && existing.syncStatus === 'SYNCED' && existing.status === dose.status) {
      return {
        success: true,
        localId: existing.id,
        pendingSync: false,
      };
    }

    const rowId = existing?.id ?? localId;
    const now = new Date().toISOString();

    await db.runAsync(
      `INSERT OR REPLACE INTO dose_logs
       (id, userId, medicineId, scheduledTime, status, takenAt, syncStatus, remoteId, createdAt)
       VALUES (?, ?, ?, ?, ?, ?, 'PENDING', ?, ?)`,
      [
        rowId,
        dose.userId,
        dose.medicineId,
        dose.scheduledTime,
        dose.status,
        dose.takenAt ?? (dose.status === 'TAKEN' ? now : null),
        existing?.remoteId ?? null,
        existing?.createdAt ?? now,
      ],
    );

    lastFailedSyncAt = 0;

    return {
      success: true,
      localId: rowId,
      pendingSync: true,
    };
  } catch (error: unknown) {
    return {
      success: false,
      localId,
      pendingSync: false,
      error: formatError(error, 'Failed to save dose locally.'),
    };
  }
}

/**
 * Returns queued dose confirmations waiting to sync for `userId`.
 */
export async function getPendingSyncRecords(userId: string): Promise<PendingDoseRecord[]> {
  if (!userId) {
    return [];
  }
  const db = await getDatabase();
  if (!db) {
    return [];
  }

  const rows = await db.getAllAsync<DoseLogRow>(
    `SELECT id, userId, medicineId, scheduledTime, status, takenAt, syncStatus, remoteId, createdAt
     FROM dose_logs
     WHERE userId = ? AND syncStatus = 'PENDING'
     ORDER BY createdAt ASC`,
    [userId],
  );
  return rows.map(mapDoseLogRow);
}

/**
 * Synchronizes queued pending dose logs for an authenticated user through Member 4's
 * shared `logDose` service. Idempotent across repeated calls and never deletes failed items.
 */
export async function syncPendingRecords(
  userId?: string,
  options: { force?: boolean } = {},
): Promise<SyncResult> {
  const resolvedUserId = (userId ?? activeOfflineUserId ?? '').trim();
  if (!resolvedUserId) {
    return {
      success: false,
      syncedCount: 0,
      failedCount: 0,
      remainingPendingCount: 0,
      skippedReason: 'Cannot synchronize records without an authenticated user.',
      errors: [],
    };
  }

  if (syncInFlightPromise) {
    return syncInFlightPromise;
  }

  if (!options.force && lastFailedSyncAt > 0 && Date.now() - lastFailedSyncAt < RETRY_COOLDOWN_MS) {
    const remaining = await getPendingSyncRecords(resolvedUserId);
    return {
      success: false,
      syncedCount: 0,
      failedCount: 0,
      remainingPendingCount: remaining.length,
      skippedReason: 'Waiting briefly before retrying failed synchronization.',
      errors: [],
    };
  }

  syncInFlightPromise = (async (): Promise<SyncResult> => {
    const db = await getDatabase();
    if (!db) {
      return {
        success: false,
        syncedCount: 0,
        failedCount: 0,
        remainingPendingCount: 0,
        skippedReason: 'Offline SQLite storage is unavailable on this platform.',
        errors: [],
      };
    }

    const pending = await getPendingSyncRecords(resolvedUserId);
    if (pending.length === 0) {
      return {
        success: true,
        syncedCount: 0,
        failedCount: 0,
        remainingPendingCount: 0,
        errors: [],
      };
    }

    let existingServerLogs: DoseLog[] = [];
    try {
      existingServerLogs = await getDoseHistory(resolvedUserId);
    } catch {
      // Proceed with individual logDose uploads; transient fetch error will be caught per record if offline.
    }

    let syncedCount = 0;
    let failedCount = 0;
    const errors: string[] = [];

    for (const record of pending) {
      try {
        // Re-check row is still PENDING and has not already received a remoteId.
        const freshRow = await db.getFirstAsync<DoseLogRow>(
          `SELECT id, userId, medicineId, scheduledTime, status, takenAt, syncStatus, remoteId, createdAt
           FROM dose_logs WHERE id = ?`,
          [record.id],
        );
        if (!freshRow || freshRow.syncStatus === 'SYNCED' || freshRow.remoteId) {
          continue;
        }

        // Deduplicate against server logs for the exact same slot + status.
        const matchingServerLog = existingServerLogs.find(
          (serverLog) =>
            serverLog.userId === record.userId &&
            serverLog.medicineId === record.medicineId &&
            serverLog.scheduledTime === record.scheduledTime &&
            serverLog.status === record.status,
        );

        const uploaded =
          matchingServerLog ??
          (await logDose({
            userId: record.userId,
            medicineId: record.medicineId,
            scheduledTime: record.scheduledTime,
            status: record.status,
            takenAt: record.takenAt,
          }));

        await db.runAsync(`UPDATE dose_logs SET syncStatus = 'SYNCED', remoteId = ? WHERE id = ?`, [
          uploaded.id,
          record.id,
        ]);
        syncedCount += 1;
      } catch (error: unknown) {
        failedCount += 1;
        errors.push(formatError(error, `Failed to sync dose ${record.id}.`));
      }
    }

    lastFailedSyncAt = failedCount > 0 ? Date.now() : 0;
    const remaining = await getPendingSyncRecords(resolvedUserId);

    return {
      success: failedCount === 0,
      syncedCount,
      failedCount,
      remainingPendingCount: remaining.length,
      errors,
    };
  })().finally(() => {
    syncInFlightPromise = null;
  });

  return syncInFlightPromise;
}

/**
 * Fetches authoritative backend/Firebase data when online and updates local cache;
 * falls back to cached SQLite data when offline or when a network call fails.
 */
export async function refreshOfflineCache(
  userId: string,
  isOnline: boolean,
): Promise<RefreshCacheResult> {
  if (!userId) {
    return {
      success: false,
      fromCache: true,
      medicines: [],
      doseLogs: [],
      profile: null,
      error: 'Authentication is required to load patient data.',
    };
  }

  if (isOnline) {
    try {
      await syncPendingRecords(userId);
      const [profile, medicines, serverLogs] = await Promise.all([
        getUserProfile(userId),
        getMedicines(userId),
        getDoseHistory(userId),
      ]);

      if (profile) {
        await cachePatientProfile(profile);
      }
      await cacheMedicines(medicines, userId);
      await cacheDoseLogs(serverLogs);

      const mergedLogs = await getCachedDoseLogs(userId);
      return {
        success: true,
        fromCache: false,
        medicines,
        doseLogs: mergedLogs,
        profile,
      };
    } catch (error: unknown) {
      const [medicines, doseLogs, profile] = await Promise.all([
        getCachedMedicines(userId),
        getCachedDoseLogs(userId),
        getCachedPatientProfile(userId),
      ]);
      return {
        success: false,
        fromCache: true,
        medicines,
        doseLogs,
        profile,
        error: formatError(error, 'Could not refresh from server; showing saved offline data.'),
      };
    }
  }

  const [medicines, doseLogs, profile] = await Promise.all([
    getCachedMedicines(userId),
    getCachedDoseLogs(userId),
    getCachedPatientProfile(userId),
  ]);
  return {
    success: true,
    fromCache: true,
    medicines,
    doseLogs,
    profile,
  };
}

/**
 * Clears cached offline data for one user (or all users when omitted) on logout
 * so sensitive health records are never exposed to the next user on this device.
 */
export async function clearOfflineCache(userId?: string): Promise<void> {
  const db = await getDatabase();
  if (!db) {
    return;
  }

  await db.withTransactionAsync(async () => {
    if (userId) {
      await db.runAsync(`DELETE FROM patient_profiles WHERE id = ?`, [userId]);
      await db.runAsync(`DELETE FROM medicines WHERE userId = ?`, [userId]);
      await db.runAsync(`DELETE FROM dose_logs WHERE userId = ?`, [userId]);
    } else {
      await db.runAsync(`DELETE FROM patient_profiles`);
      await db.runAsync(`DELETE FROM medicines`);
      await db.runAsync(`DELETE FROM dose_logs`);
    }
  });
}
