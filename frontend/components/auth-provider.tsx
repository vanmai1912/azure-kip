"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";

import * as api from "@/lib/api";
import { rememberHome } from "@/lib/session-hint";
import { landingPath } from "@/lib/workplace";

type AuthState =
  | { status: "loading" }
  | { status: "anonymous" }
  | { status: "error"; error: api.ApiError }
  | { status: "signed-in"; me: api.Me };

type Auth = {
  state: AuthState;
  reload: () => Promise<void>;
  login: (input: api.LoginInput) => Promise<void>;
  register: (input: api.RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<Auth | null>(null);

async function loadState(): Promise<AuthState> {
  try {
    return { status: "signed-in", me: await api.getMe() };
  } catch (error) {
    if (!(error instanceof api.ApiError)) throw error;
    // A lost connection must not look like being signed out
    return error.code === "not_authenticated" ? { status: "anonymous" } : { status: "error", error };
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: "loading" });

  // The first login check can end after someone signed in; only the newest result counts
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const turn = ++latest.current;
    const next = await loadState();
    if (turn !== latest.current) return;
    if (next.status === "signed-in") rememberHome(landingPath(next.me));
    if (next.status === "anonymous") rememberHome(null);
    setState(next);
  }, []);

  const auth = useMemo<Auth>(
    () => ({
      state,
      reload,
      login: async (input) => {
        await api.login(input);
        await reload();
      },
      register: async (input) => {
        await api.register(input);
        await reload();
      },
      logout: async () => {
        await api.logout();
        latest.current++;
        rememberHome(null);
        setState({ status: "anonymous" });
      },
    }),
    [state, reload],
  );

  return <AuthContext value={auth}>{children}</AuthContext>;
}

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("useAuth must be used inside AuthProvider");
  return auth;
}
