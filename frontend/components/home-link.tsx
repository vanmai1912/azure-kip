"use client";

import type { ReactNode } from "react";
import { useSyncExternalStore } from "react";

import { ButtonLink } from "@/components/ui";
import { readHome } from "@/lib/session-hint";

const never = () => () => {};
const home = () => readHome() ?? "/choose";

/** Goes straight to the workplace, without a stop at the login page. */
export function HomeLink({ className, children }: { className?: string; children: ReactNode }) {
  const href = useSyncExternalStore(never, home, () => "/choose");
  return (
    <ButtonLink primary href={href} className={className}>
      {children}
    </ButtonLink>
  );
}
