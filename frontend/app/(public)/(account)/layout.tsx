import type { ReactNode } from "react";

import { AnonymousOnly } from "@/components/auth-gate";
import { Brand } from "@/components/ui";

import { TodayChart } from "../previews";

/** Laptop: product on the left, form on the right. Smaller screens show only the form. */
export default function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <aside className="hidden content-center gap-12 bg-fill px-10 py-16 lg:grid xl:px-16">
        <p className="text-[40px] leading-[1.1] font-bold tracking-[-0.03em] text-balance xl:text-[52px]">
          Biết ngay hôm&nbsp;nay ai&nbsp;đang&nbsp;làm
        </p>
        <div className="grid gap-6">
          <TodayChart />
          <p className="text-[13px] text-soft">Dữ liệu minh hoạ</p>
        </div>
      </aside>
      <div className="grid grid-rows-[auto_1fr] gap-10 px-5 py-6 md:px-10 xl:px-16">
        <Brand />
        <main className="@container mx-auto grid w-full max-w-[640px] content-start gap-6 lg:content-center lg:pb-16">
          <AnonymousOnly>{children}</AnonymousOnly>
        </main>
      </div>
    </div>
  );
}
