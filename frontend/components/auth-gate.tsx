"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";

import { useAuth } from "@/components/auth-provider";
import { FirstPassword } from "@/components/first-password";
import { Brand, ErrorNotice, PUBLIC_WIDTH } from "@/components/ui";
import { landingPath } from "@/lib/workplace";

/** Asks the API who this is. Only pages that need the answer call it, so the home page stays static. */
function useCheckedAuth() {
  const auth = useAuth();
  const { state, reload } = auth;
  const isUnchecked = state.status === "loading";
  useEffect(() => {
    if (isUnchecked) reload();
  }, [isUnchecked, reload]);
  return auth;
}

function useRedirect(target: string | null) {
  const router = useRouter();
  useEffect(() => {
    if (target) router.replace(target);
  }, [target, router]);
}

/** For pages behind the login: shows only `fallback` until the login check is done. */
export function SignedInOnly({ fallback, children }: { fallback: ReactNode; children: ReactNode }) {
  const { state, reload } = useCheckedAuth();
  useRedirect(state.status === "anonymous" ? "/login" : null);

  if (state.status === "error") {
    return (
      <div className={`${PUBLIC_WIDTH} grid gap-10 py-6`}>
        <Brand />
        <ErrorNotice error={state.error} onRetry={reload} />
      </div>
    );
  }
  if (state.status !== "signed-in") return fallback;
  return state.me.must_change_password ? <FirstPassword /> : children;
}

/**
 * For login and register: always in the static HTML for search engines. Someone who is signed in
 * sees a short note instead of a form that would disappear a moment later.
 */
export function AnonymousOnly({ children }: { children: ReactNode }) {
  const { state } = useCheckedAuth();
  useRedirect(state.status === "signed-in" ? landingPath(state.me) : null);
  // The check failed, so the form is the only way forward
  const isOpening = state.status !== "error";
  return (
    <>
      <p className={isOpening ? "hidden text-soft signed-in:block" : "hidden"}>Đang mở Kíp…</p>
      <div className={isOpening ? "contents signed-in:hidden" : "contents"}>{children}</div>
    </>
  );
}
