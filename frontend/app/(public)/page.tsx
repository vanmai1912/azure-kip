import Link from "next/link";
import type { ReactNode } from "react";

import { HomeLink } from "@/components/home-link";
import { Brand, ButtonLink, PUBLIC_WIDTH } from "@/components/ui";
import { publicMetadata, SITE_URL } from "@/lib/site";

import { LeavePreview, PlanPreview, ProductPreview, WeekPreview } from "./previews";

export const metadata = publicMetadata({
  path: "/",
  title: "Kíp: phần mềm chấm công miễn phí cho quán và cửa hàng",
  description:
    "Nhân viên bấm vào ca trên điện thoại, chủ quán xem giờ làm, đi muộn và đơn nghỉ trên một trang web. Miễn phí, không cần cài ứng dụng.",
});

// Tells search engines which name to show above the results
const SITE_DATA = { "@context": "https://schema.org", "@type": "WebSite", name: "Kíp", url: `${SITE_URL}/` };

const STEPS = [
  { title: "Đăng ký công ty", text: "Nhập tên công ty và chi nhánh đầu tiên." },
  { title: "Đặt lịch làm", text: "Rồi thêm nhân viên. Mỗi người có một tài khoản riêng." },
  { title: "Bấm vào ca", text: "Nhân viên đăng nhập và bắt đầu chấm công." },
];

const QUESTIONS = [
  { question: "Kíp có mất phí không?", answer: "Không. Kíp miễn phí cho quán và cửa hàng." },
  {
    question: "Nhân viên có phải cài ứng dụng không?",
    answer: "Không. Mở trang web trên điện thoại hoặc máy tính rồi đăng nhập.",
  },
  {
    question: "Tôi có nhiều chi nhánh thì sao?",
    answer: "Mỗi chi nhánh có bảng công riêng. Chủ công ty xem được tất cả.",
  },
  {
    question: "Nhân viên làm ở hai nơi cùng dùng Kíp thì sao?",
    answer: "Họ dùng chung một tài khoản và chọn nơi làm việc khi đăng nhập.",
  },
];

const SECTIONS = [
  { href: "#tinh-nang", label: "Tính năng" },
  { href: "#cach-dung", label: "Cách dùng" },
  { href: "#cau-hoi", label: "Câu hỏi" },
];

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="text-[30px] leading-[1.15] font-bold tracking-[-0.028em] text-balance sm:text-[42px]">{children}</h2>
  );
}

function Feature({ title, text, className, children }: { title: string; text: string; className: string; children: ReactNode }) {
  return (
    <section className={`grid grid-cols-1 content-between gap-8 rounded-[26px] bg-[#f3f5f4] p-6 sm:p-9 ${className}`}>
      <div className="grid content-start gap-2">
        <h3 className="text-[24px] leading-[1.2] font-bold tracking-[-0.025em] text-balance sm:text-[27px]">{title}</h3>
        <p className="max-w-[46ch] text-[17px] text-pretty text-soft">{text}</p>
      </div>
      {children}
    </section>
  );
}

/** Both versions are in the static HTML; CSS shows the right one before the first paint. */
function StartButton({ children }: { children: ReactNode }) {
  const look = "rounded-[14px] px-7 py-4 text-[18px]";
  return (
    <>
      <span className="signed-in:hidden">
        <ButtonLink primary href="/register" className={look}>
          {children}
        </ButtonLink>
      </span>
      <span className="hidden signed-in:contents">
        <HomeLink className={look}>Vào trải nghiệm ngay</HomeLink>
      </span>
    </>
  );
}

export default function HomePage() {
  return (
    <div className="overflow-x-clip bg-white bg-[linear-gradient(#d9f1df,#fff_760px)] bg-no-repeat">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(SITE_DATA) }} />

      <header className={`${PUBLIC_WIDTH} flex items-center justify-between gap-4 py-5 lg:grid lg:grid-cols-[1fr_auto_1fr]`}>
        <Brand />
        <nav aria-label="Trong trang này" className="hidden gap-9 font-medium text-[#3f4742] lg:flex">
          {SECTIONS.map(({ href, label }) => (
            <a key={href} href={href} className="hover:text-ink">
              {label}
            </a>
          ))}
        </nav>
        <nav aria-label="Tài khoản" className="flex items-center gap-4 justify-self-end sm:gap-6">
          <Link href="/login" className="font-medium hover:underline underline-offset-3 signed-in:hidden">
            Đăng nhập
          </Link>
          <span className="signed-in:hidden">
            <ButtonLink primary href="/register">
              Đăng ký
            </ButtonLink>
          </span>
          <span className="hidden signed-in:contents">
            <HomeLink>Vào trải nghiệm ngay</HomeLink>
          </span>
        </nav>
      </header>

      <main className={`${PUBLIC_WIDTH} grid grid-cols-1 gap-24 pt-12 pb-20 sm:gap-32 sm:pt-16`}>
        <section className="grid grid-cols-1 gap-14 sm:gap-16">
          <div className="grid justify-items-center gap-5 text-center">
            <h1 className="text-[clamp(42px,6.4vw,88px)] leading-[1.05] font-bold tracking-[-0.045em] text-balance">
              {/* Joined with hard spaces so a line never breaks inside "đang làm" */}
              Cả&nbsp;quán ai&nbsp;đang&nbsp;làm, <br className="hidden sm:inline" />
              nhìn&nbsp;là&nbsp;biết
            </h1>
            <p className="max-w-[34em] text-[18px] text-pretty text-[#4d554f] sm:text-[20px]">
              Kíp là phần mềm chấm công trên web cho quán và cửa hàng. Nhân viên bấm vào ca trên điện thoại. Bạn thấy
              ngay ai có mặt, ai đến muộn, ai chưa tới.
            </p>
            <div className="mt-2 grid justify-items-center gap-3">
              <StartButton>Đăng ký miễn phí</StartButton>
              <p className="text-[14px] text-soft">Không cần cài ứng dụng</p>
            </div>
          </div>
          <ProductPreview />
        </section>

        <section id="tinh-nang" className="grid scroll-mt-8 grid-cols-1 gap-8 sm:gap-10">
          <SectionTitle>Hết sổ chấm công, hết cộng giờ bằng tay</SectionTitle>
          <div className="grid grid-cols-1 gap-[18px] lg:grid-cols-6">
            <Feature
              title="Bảng công tự tính"
              text="Kíp so giờ vào, giờ ra với lịch làm. Đi muộn, về sớm, thiếu hay dư giờ đều được cộng sẵn theo ngày, tuần, tháng."
              className="lg:col-span-4"
            >
              <WeekPreview />
            </Feature>
            <Feature
              title="Xin nghỉ trong một phút"
              text="Nhân viên gửi đơn trên Kíp. Bạn duyệt xong, bảng công tự cập nhật."
              className="lg:col-span-2"
            >
              <LeavePreview />
            </Feature>
            <Feature
              title="Lịch cố định hay chia ca đều được"
              text="Người làm toàn thời gian theo lịch cố định. Người làm bán thời gian theo ca và theo thứ trong tuần."
              className="lg:col-span-6 lg:grid-cols-[2fr_3fr] lg:items-center lg:gap-14"
            >
              <PlanPreview />
            </Feature>
          </div>
        </section>

        <section id="cach-dung" className="grid scroll-mt-8 gap-8 sm:gap-10">
          <SectionTitle>Bắt đầu trong ba bước</SectionTitle>
          <ol className="grid gap-8 sm:grid-cols-3 sm:gap-10">
            {STEPS.map((step, index) => (
              <li key={step.title} className="grid content-start gap-1.5">
                <span
                  aria-hidden
                  className="mb-2 grid size-11 place-items-center rounded-full bg-[#e0f5e5] text-[18px] font-bold text-green"
                >
                  {index + 1}
                </span>
                <h3 className="text-[20px] font-bold tracking-[-0.015em]">{step.title}</h3>
                <p className="text-[17px] text-pretty text-soft">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="cau-hoi" className="grid scroll-mt-8 gap-8 sm:gap-10">
          <SectionTitle>Câu hỏi thường gặp</SectionTitle>
          <div className="grid gap-x-14 gap-y-9 sm:grid-cols-2">
            {QUESTIONS.map(({ question, answer }) => (
              <div key={question} className="grid content-start gap-1.5">
                <h3 className="text-[20px] font-bold tracking-[-0.015em] text-balance">{question}</h3>
                <p className="max-w-[52ch] text-[17px] text-pretty text-soft">{answer}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="grid justify-items-center gap-8 rounded-[32px] bg-[linear-gradient(#d9f1df,#eef9f0)] px-6 py-16 text-center sm:py-24">
          <SectionTitle>Chấm công ca tiếp theo bằng Kíp</SectionTitle>
          <StartButton>Đăng ký miễn phí</StartButton>
        </section>
      </main>
    </div>
  );
}
