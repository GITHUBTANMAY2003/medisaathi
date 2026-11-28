import { useCallback, useEffect, useState } from 'react';

type AsyncState<T> = {
  data: T | undefined;
  error: Error | null;
  loading: boolean;
  /** Runs the request again, for example from a "Try again" button. */
  reload: () => void;
};

type Result<T> = { key: string; data?: T; error: Error | null };

/**
 * Runs an async function when `deps` change and tracks loading, error and data.
 * `deps` must be simple values (strings, numbers, booleans).
 */
export function useAsync<T>(load: () => Promise<T>, deps: readonly unknown[]): AsyncState<T> {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result<T> | null>(null);
  // Identifies the current request; while the stored result is for another key, we are loading.
  const key = JSON.stringify([...deps, attempt]);

  useEffect(() => {
    let cancelled = false;
    load()
      .then((data) => {
        if (!cancelled) setResult({ key, data, error: null });
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setResult({ key, error: err instanceof Error ? err : new Error(String(err)) });
        }
      });
    return () => {
      cancelled = true;
    };
    // `key` already covers `deps`; `load` is a new function on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const current = result?.key === key ? result : null;

  return {
    data: current?.data,
    error: current?.error ?? null,
    loading: current === null,
    reload,
  };
}
