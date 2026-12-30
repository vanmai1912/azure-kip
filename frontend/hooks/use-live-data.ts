"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { useAuth } from "@/components/auth-provider";
import { ApiError } from "@/lib/api";

const REFRESH_EVERY = 60_000;

type Result<T> = { data: T | null; error: ApiError | null; clockOffset: number };

/**
 * Loads data, then keeps it fresh: every minute, and when the person comes back to the tab.
 * Wrap `load` in useCallback. Older answers never replace newer ones.
 */
export function useLiveData<T extends { now: string }>(load: () => Promise<T>) {
  const { reload: checkLogin } = useAuth();
  const [result, setResult] = useState<Result<T>>({ data: null, error: null, clockOffset: 0 });
  const latest = useRef(0);

  const run = useCallback(
    async (request: () => Promise<T>): Promise<ApiError | null> => {
      const turn = ++latest.current;
      try {
        const data = await request();
        if (turn === latest.current) {
          setResult({ data, error: null, clockOffset: Date.parse(data.now) - Date.now() });
        }
        return null;
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
        if (turn === latest.current) {
          // Signed out elsewhere: the login gate takes over from here
          if (error.code === "not_authenticated") await checkLogin();
          else setResult((previous) => ({ ...previous, error }));
        }
        return error;
      }
    },
    [checkLogin],
  );

  const refresh = useCallback(() => run(load), [run, load]);

  useEffect(() => {
    const refreshIfVisible = () => {
      if (!document.hidden) refresh();
    };
    refresh();
    const timer = setInterval(refreshIfVisible, REFRESH_EVERY);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [refresh]);

  return { ...result, refresh, run };
}

function everySecond(notify: () => void): () => void {
  const timer = setInterval(notify, 1000);
  return () => clearInterval(timer);
}

/** The server's time, rounded down to the minute. Renders again only when the minute changes. */
export function useServerMinute(clockOffset: number): number {
  const read = () => Math.floor((Date.now() + clockOffset) / 60_000) * 60_000;
  return useSyncExternalStore(everySecond, read, () => 0);
}
