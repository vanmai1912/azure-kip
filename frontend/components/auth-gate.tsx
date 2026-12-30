"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";

import { useAuth } from "@/components/auth-provider";
import { Button, PAGE_WIDTH } from "@/components/ui";
import { errorMessage } from "@/lib/messages";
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

/** For pages behind the login: shows nothing until the login check is done. */
export function SignedInOnly({ children }: { children: ReactNode }) {
  const { state, reload } = useCheckedAuth();
  useRedirect(state.status === "anonymous" ? "/login" : null);

  if (state.status === "error") {
    return (
      <div className={`${PAGE_WIDTH} grid justify-items-start gap-4 py-12`} role="alert">
        <p>{errorMessage(state.error)}</p>
        <Button type="button" onClick={reload}>
          Thử lại
        </Button>
      </div>
    );
  }
  return state.status === "signed-in" ? children : null;
}

/** For login and register: always in the static HTML, then hidden once someone is signed in. */
export function AnonymousOnly({ children }: { children: ReactNode }) {
  const { state } = useCheckedAuth();
  const target = state.status === "signed-in" ? landingPath(state.me) : null;
  useRedirect(target);
  return target ? null : children;
}
