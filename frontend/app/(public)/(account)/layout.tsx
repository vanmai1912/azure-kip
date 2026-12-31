import type { ReactNode } from "react";

import { AnonymousOnly } from "@/components/auth-gate";
import { Brand } from "@/components/ui";

import { TodayChart } from "../previews";

/** Laptop: product on the left, form on the right. Smaller screens show only the form. */
export default function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh bg-white lg:grid-cols-2">
      <aside className="hidden p-4 pr-0 lg:grid">
        <div className="grid content-center justify-items-center rounded-[28px] bg-[linear-gradient(160deg,#cdeed5,#eef8f0_70%)] px-8 py-14 xl:px-14">
          <div className="grid w-full max-w-[760px] gap-10">
            <p className="max-w-[11em] text-[clamp(40px,3.6vw,60px)] leading-[1.06] font-bold tracking-[-0.04em] text-balance">
              Cả&nbsp;quán ai&nbsp;đang&nbsp;làm, nhìn&nbsp;là&nbsp;biết
            </p>
            <div className="grid gap-4">
              <div className="card px-6 pt-5 pb-2">
                <TodayChart />
              </div>
              <p className="text-[13px] text-[#4d554f]">Dữ liệu minh hoạ</p>
            </div>
          </div>
        </div>
      </aside>
      <div className="grid grid-cols-1 grid-rows-[auto_1fr] gap-10 px-5 py-6 md:px-10 xl:px-14">
        <Brand />
        <main className="@container mx-auto grid w-full max-w-[620px] grid-cols-1 content-start gap-7 pt-4 lg:content-center lg:pt-0 lg:pb-16">
          <AnonymousOnly>{children}</AnonymousOnly>
        </main>
      </div>
    </div>
  );
}
