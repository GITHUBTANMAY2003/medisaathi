import { useCallback, useEffect, useRef, useState } from 'react';

import { errorMessage } from '@/services/api';
import { getDoseHistory } from '@/services/doseService';
import { getMedicines } from '@/services/medicineService';
import type { DoseLog, Medicine } from '@/types';
import { addDays, startOfDay } from '@/utils/schedule';

export type PatientData = {
  medicines: Medicine[];
  logs: DoseLog[];
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  updatedAt: Date | null;
  reload: () => Promise<void>;
  /** Optimistically put a log in place (same medicine + scheduled time replaces the old one). */
  upsertLog: (log: DoseLog) => void;
  setMedicines: (fn: (m: Medicine[]) => Medicine[]) => void;
};

/**
 * Loads a patient's medicines and the last `days` days of dose logs (patient or approved caregiver).
 * `pollMs` > 0 refreshes in the background ("Live" on the caregiver dashboard).
 */
export function usePatientData(
  patientId: string | null | undefined,
  days = 8,
  pollMs = 0,
): PatientData {
  const [medicines, setMeds] = useState<Medicine[]>([]);
  const [logs, setLogs] = useState<DoseLog[]>([]);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const loadedFor = useRef<string | null>(null);

  const load = useCallback(
    async (background: boolean) => {
      if (!patientId) return;
      if (!background && loadedFor.current === patientId) setRefreshing(true);
      try {
        const from = addDays(startOfDay(new Date()), -(days - 1));
        const to = addDays(startOfDay(new Date()), 1);
        const [m, l] = await Promise.all([
          getMedicines(patientId),
          getDoseHistory(patientId, { from: from.toISOString(), to: to.toISOString() }),
        ]);
        setMeds(m);
        setLogs(l);
        setError(null);
        setUpdatedAt(new Date());
        loadedFor.current = patientId;
      } catch (err) {
        if (!background) setError(errorMessage(err));
      } finally {
        setLoadedKey(`${patientId}|${days}`);
        setRefreshing(false);
      }
    },
    [patientId, days],
  );

  useEffect(() => {
    const first = setTimeout(() => void load(false), 0);
    return () => clearTimeout(first);
  }, [load]);

  useEffect(() => {
    if (!pollMs || !patientId) return;
    const id = setInterval(() => void load(true), pollMs);
    return () => clearInterval(id);
  }, [pollMs, patientId, load]);

  const upsertLog = useCallback((log: DoseLog) => {
    setLogs((prev) => {
      const t = new Date(log.scheduledTime).getTime();
      const rest = prev.filter(
        (l) => !(l.medicineId === log.medicineId && new Date(l.scheduledTime).getTime() === t),
      );
      return [...rest, log];
    });
  }, []);

  const reload = useCallback(() => load(false), [load]);
  const loading = !!patientId && loadedKey !== `${patientId}|${days}`;
  const setMedicines = useCallback((fn: (m: Medicine[]) => Medicine[]) => setMeds(fn), []);

  return {
    medicines,
    logs,
    loading,
    refreshing,
    error,
    updatedAt,
    reload,
    upsertLog,
    setMedicines,
  };
}
