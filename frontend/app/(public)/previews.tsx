import type { ReactNode } from "react";

/** Pictures of the product for the home page. All names and numbers are samples. */

const DAY_START = 6;
const DAY_END = 23;
const NOW = 14.5;
const HOUR_MARKS = [8, 12, 16, 20];

type Shift = [start: number, end: number];

type TodayRow = {
  name: string;
  job: string;
  status: string;
  tone: "working" | "problem" | "quiet";
  planned?: Shift;
  worked?: Shift;
};

const TODAY: TodayRow[] = [
  { name: "Minh Anh", job: "Pha chế", status: "Đang làm", tone: "working", planned: [8, 17], worked: [8, NOW] },
  { name: "Quốc Bảo", job: "Phục vụ", status: "Muộn 15 phút", tone: "problem", planned: [8, 17], worked: [8.25, NOW] },
  { name: "Thanh Trúc", job: "Thu ngân", status: "Đã tan ca", tone: "quiet", planned: [7, 11], worked: [7, 11] },
  { name: "Hải Đăng", job: "Phục vụ", status: "Vào ca lúc 17:00", tone: "quiet", planned: [17, 22] },
  { name: "Lan Chi", job: "Pha chế", status: "Nghỉ phép", tone: "quiet" },
];

const TONES = { working: "text-green", problem: "text-red", quiet: "text-soft" };

const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

const WEEK: { name: string; hours: (number | null)[]; required: number }[] = [
  { name: "Minh Anh", hours: [8, 8, 8, 8, 8, 8, null], required: 48 },
  { name: "Quốc Bảo", hours: [8, 7.5, 8, 8, 8, 8, null], required: 48 },
  { name: "Thanh Trúc", hours: [4, null, 4, null, 4, 4, 4], required: 20 },
  { name: "Hải Đăng", hours: [null, 5, null, 5, null, 5, 4], required: 20 },
];

const formatHours = (hours: number) => hours.toLocaleString("vi-VN");

const percent = (hour: number) => ((hour - DAY_START) / (DAY_END - DAY_START)) * 100;

const barStyle = ([start, end]: Shift) => ({ left: `${percent(start)}%`, width: `${percent(end) - percent(start)}%` });

function Preview({ children }: { children: ReactNode }) {
  return (
    <figure className="grid min-w-0 gap-3">
      <div className="min-w-0 rounded-[18px] bg-fill px-5 py-6 sm:rounded-[24px] sm:px-10 sm:py-9">{children}</div>
      <figcaption className="text-center text-[13px] text-soft">Dữ liệu minh hoạ</figcaption>
    </figure>
  );
}

// Sized by its container, because it also sits in half a screen next to the login form
const ROW =
  "grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 @lg:grid-cols-[110px_1fr_120px] @lg:gap-x-6 @4xl:grid-cols-[180px_1fr_160px]";
const BAR_CELL = "col-span-2 row-start-2 @lg:col-span-1 @lg:col-start-2 @lg:row-start-1";

export function TodayChart() {
  return (
    <div className="@container">
      <div className={`${ROW} mb-4`}>
        <p className="col-span-2 text-[20px] font-semibold @lg:col-span-1 @lg:text-[15px]">Hôm nay</p>
        <div aria-hidden className={`${BAR_CELL} relative h-5 text-[12px] text-soft`}>
          {HOUR_MARKS.map((hour) => (
            <span key={hour} className="absolute -translate-x-1/2" style={{ left: `${percent(hour)}%` }}>
              {hour}:00
            </span>
          ))}
        </div>
      </div>
      <ul className="grid gap-6 @lg:gap-5">
        {TODAY.map((row) => (
          <li key={row.name} className={ROW}>
            <span className="leading-[1.35]">
              <span className="block font-medium">{row.name}</span>
              <span className="block text-[13px] text-soft">{row.job}</span>
            </span>
            <span className={`text-right text-[13px] ${TONES[row.tone]}`}>{row.status}</span>
            <span aria-hidden className={`${BAR_CELL} relative h-2.5`}>
              {row.planned && <i className="absolute inset-y-0 rounded-full bg-[#dcdce1]" style={barStyle(row.planned)} />}
              {row.worked && <i className="absolute inset-y-0 rounded-full bg-[#34c759]" style={barStyle(row.worked)} />}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function TodayPreview() {
  return (
    <Preview>
      <TodayChart />
    </Preview>
  );
}

// Phones show only the totals: the comparison matters more than each day
const DAY_CELL = "hidden md:table-cell";

export function WeekPreview() {
  return (
    <Preview>
      <table className="w-full table-fixed tabular-nums">
        <thead className="text-[13px] text-soft">
          <tr>
            <th scope="col" className="pb-3 text-left font-normal md:w-[24%]">
              Tuần này
            </th>
            {WEEKDAYS.map((day) => (
              <th key={day} scope="col" className={`${DAY_CELL} pb-3 text-right font-normal`}>
                {day}
              </th>
            ))}
            <th scope="col" className="w-[22%] pb-3 text-right font-normal md:w-[11%]">
              Tổng giờ
            </th>
            <th scope="col" className="w-[36%] pb-3 text-right font-normal md:w-[18%]">
              So với lịch
            </th>
          </tr>
        </thead>
        <tbody>
          {WEEK.map(({ name, hours, required }) => {
            const total = hours.reduce<number>((sum, value) => sum + (value ?? 0), 0);
            const missing = required - total;
            return (
              <tr key={name}>
                <th scope="row" className="py-2.5 text-left font-medium whitespace-nowrap">
                  {name}
                </th>
                {hours.map((value, index) => (
                  <td key={WEEKDAYS[index]} className={`${DAY_CELL} text-right ${value === null ? "text-soft" : ""}`}>
                    {value === null ? "–" : formatHours(value)}
                  </td>
                ))}
                <td className="text-right font-semibold">{formatHours(total)}</td>
                <td className={`text-right whitespace-nowrap ${missing > 0 ? "text-red" : "text-soft"}`}>
                  {missing > 0 ? `Thiếu ${formatHours(missing)} giờ` : "Đủ"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Preview>
  );
}
