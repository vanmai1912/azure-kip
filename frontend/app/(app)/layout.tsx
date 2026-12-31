import type { Metadata } from "next";
import type { ReactNode } from "react";

import { AppShell, AppShellSkeleton } from "@/components/app-shell";
import { SignedInOnly } from "@/components/auth-gate";

// Pages behind the login: rendered in the browser and kept out of search results
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <SignedInOnly fallback={<AppShellSkeleton />}>
      <AppShell>{children}</AppShell>
    </SignedInOnly>
  );
}
