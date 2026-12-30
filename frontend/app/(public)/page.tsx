import Link from "next/link";
import type { ReactNode } from "react";

import { Brand, ButtonLink, PAGE_WIDTH } from "@/components/ui";
import { publicMetadata, SITE_URL } from "@/lib/site";

import { TodayPreview, WeekPreview } from "./previews";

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

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="text-[28px] leading-[1.2] font-bold tracking-[-0.02em] text-balance sm:text-[36px]">{children}</h2>
  );
}

function SectionText({ children }: { children: ReactNode }) {
  return <p className="max-w-[60ch] text-[17px] text-pretty text-soft">{children}</p>;
}

export default function HomePage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(SITE_DATA) }} />

      <header className={`${PAGE_WIDTH} flex items-center justify-between gap-4 py-4`}>
        <Brand />
        <nav aria-label="Tài khoản" className="flex items-center gap-4 sm:gap-6">
          <Link href="/login" className="hover:underline underline-offset-3">
            Đăng nhập
          </Link>
          <ButtonLink href="/register">Đăng ký<span className="hidden sm:inline"> công ty</span></ButtonLink>
        </nav>
      </header>

      <main className={`${PAGE_WIDTH} grid gap-24 pt-14 pb-24 sm:gap-36 sm:pt-20 sm:pb-36`}>
        <section className="grid gap-14 sm:gap-20">
          <div className="grid justify-items-center gap-6 text-center">
            <h1 className="text-[38px] leading-[1.08] font-bold tracking-[-0.03em] text-balance sm:text-[68px] xl:text-[88px]">
              {/* Joined with hard spaces so a line never breaks inside "hôm nay" */}
              Biết ngay hôm&nbsp;nay <br className="hidden sm:inline" />
              ai&nbsp;đang&nbsp;làm
            </h1>
            <p className="max-w-[56ch] text-[17px] text-pretty text-soft sm:text-[19px]">
              Kíp là phần mềm chấm công trên web cho quán và cửa hàng. Nhân viên bấm vào ca, tan ca trên điện thoại. Bạn
              xem giờ làm của từng người trên một trang.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-[17px]">
              <ButtonLink primary href="/register">
                Đăng ký công ty
              </ButtonLink>
              <Link href="/login" className="text-green underline-offset-3 hover:underline">
                Tôi đã có tài khoản
              </Link>
            </div>
            <p className="text-[13px] text-soft">Miễn phí. Không cần cài ứng dụng.</p>
          </div>
          <TodayPreview />
        </section>

        <section className="grid gap-10 xl:grid-cols-[1fr_2fr] xl:items-center xl:gap-16">
          <div className="grid gap-4">
            <SectionTitle>Bảng công tự tính</SectionTitle>
            <SectionText>
              Kíp so giờ vào, giờ ra với lịch làm của từng người. Ai đi muộn, về sớm, thiếu hay dư giờ đều hiện sẵn theo
              ngày, tuần, tháng.
            </SectionText>
          </div>
          <WeekPreview />
        </section>

        <div className="grid gap-16 md:grid-cols-2 md:gap-16">
          <section className="grid content-start gap-4">
            <SectionTitle>Lịch cố định hay chia ca đều được</SectionTitle>
            <SectionText>
              Người làm toàn thời gian theo lịch cố định. Người làm bán thời gian theo ca và theo thứ trong tuần.
            </SectionText>
          </section>
          <section className="grid content-start gap-4">
            <SectionTitle>Xin nghỉ không cần nhắn tin</SectionTitle>
            <SectionText>Nhân viên gửi đơn nghỉ phép trên Kíp. Bạn duyệt xong, bảng công tự cập nhật.</SectionText>
          </section>
        </div>

        <section className="grid gap-10">
          <SectionTitle>Bắt đầu trong ba bước</SectionTitle>
          <ol className="grid gap-8 sm:grid-cols-3 sm:gap-12">
            {STEPS.map((step, index) => (
              <li key={step.title} className="grid content-start gap-1.5">
                <span aria-hidden className="text-[28px] font-bold tracking-[-0.02em] text-soft">
                  {index + 1}
                </span>
                <h3 className="text-[19px] font-semibold">{step.title}</h3>
                <p className="text-[17px] text-pretty text-soft">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="grid gap-10">
          <SectionTitle>Câu hỏi thường gặp</SectionTitle>
          <div className="grid gap-x-12 gap-y-8 sm:grid-cols-2 xl:grid-cols-4">
            {QUESTIONS.map(({ question, answer }) => (
              <div key={question} className="grid content-start gap-1.5">
                <h3 className="text-[19px] font-semibold text-balance">{question}</h3>
                <p className="text-[17px] text-pretty text-soft">{answer}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="grid justify-items-center gap-7 text-center">
          <SectionTitle>Chấm công ca tiếp theo bằng Kíp</SectionTitle>
          <ButtonLink primary href="/register" className="text-[17px]">
            Đăng ký công ty
          </ButtonLink>
        </section>
      </main>
    </>
  );
}
