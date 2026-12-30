import type { Metadata } from "next";
import type { ReactNode } from "react";

import { SignedInOnly } from "@/components/auth-gate";
import { LogoutButton } from "@/components/logout-button";
import { Brand, PAGE_WIDTH } from "@/components/ui";

// Pages behind the login: rendered in the browser and kept out of search results
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <SignedInOnly>
      <header className={`${PAGE_WIDTH} flex items-center justify-between gap-4 py-4`}>
        <Brand />
        <LogoutButton />
      </header>
      <main className={`${PAGE_WIDTH} grid grid-cols-1 content-start gap-6 pt-8 pb-16`}>{children}</main>
    </SignedInOnly>
  );
}
