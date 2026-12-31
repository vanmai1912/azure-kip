"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useAuth } from "@/components/auth-provider";
import { ApiError } from "@/lib/api";

type Result<T> = { data: T | null; error: ApiError | null };

/** Loads data once. Wrap `load` in useCallback. For screens that must stay fresh, use useLiveData. */
export function useLoad<T>(load: () => Promise<T>) {
  const { reload: checkLogin } = useAuth();
  const [result, setResult] = useState<Result<T>>({ data: null, error: null });
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const turn = ++latest.current;
    try {
      const data = await load();
      if (turn === latest.current) setResult({ data, error: null });
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (turn !== latest.current) return;
      // Signed out elsewhere: the login gate takes over from here
      if (error.code === "not_authenticated") await checkLogin();
      else setResult((previous) => ({ ...previous, error }));
    }
  }, [load, checkLogin]);

  useEffect(() => {
    reload();
  }, [reload]);

  const setData = useCallback((data: T) => setResult({ data, error: null }), []);
  return { ...result, reload, setData };
}
