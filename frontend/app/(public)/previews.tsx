import type { ReactNode } from "react";

import { Icon, Mark, type IconName } from "@/components/icons";
import { Avatar, Person } from "@/components/ui";
import { rangeOf, TimeAxis, TimeBar } from "@/components/work-timeline";
import type { WorkDay } from "@/lib/api";

/** Pictures of the product, drawn with its own parts. All names and numbers are samples. */

const DAY_START = "2026-12-31T00:00:00+07:00";
const at = (hour: number) => new Date(Date.parse(DAY_START) + hour * 3_600_000).toISOString();
const NOW = Date.parse(at(14.5));

type Shift = [start: number, end: number];

function sampleDay(planned: Shift, worked?: [start: number, end?: number], breakHours = 0): WorkDay {
  const [start, end] = planned;
  const [arrived, left] = worked ?? [];
  return {
    planned_start_at: at(start),
    planned_end_at: at(end),
    required_minutes: (end - start - breakHours) * 60,
    check_in_at: arrived === undefined ? null : at(arrived),
    check_out_at: left === undefined ? null : at(left),
    is_working: arrived !== undefined && left === undefined,
    worked_minutes: arrived === undefined ? 0 : Math.round(((left ?? 14.5) - arrived - breakHours) * 60),
    late_minutes: arrived === undefined ? 0 : Math.max(0, (arrived - start) * 60),
    early_minutes: 0,
  };
}

const PEOPLE: { name: string; job: string; day: WorkDay; status: string; isProblem?: boolean }[] = [
  { name: "Trần Thanh Trúc", job: "Thu ngân", day: sampleDay([7, 11], [7, 11]), status: "Đã tan ca" },
  { name: "Lê Minh Anh", job: "Pha chế", day: sampleDay([8, 17], [8], 1), status: "Đang làm" },
  { name: "Phạm Quốc Bảo", job: "Phục vụ", day: sampleDay([8, 17], [9], 1), status: "Muộn 1 giờ", isProblem: true },
  { name: "Võ Hải Đăng", job: "Phục vụ", day: sampleDay([13, 22]), status: "Chưa vào ca", isProblem: true },
  { name: "Đỗ Khánh Vy", job: "Pha chế", day: sampleDay([17, 22]), status: "Vào ca lúc 17:00" },
];

const RANGE = rangeOf(
  DAY_START,
  PEOPLE.map(({ day }) => day),
);

// Sized by its container, because it also sits in half a screen next to the login form
const ROW =
  "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2.5 @2xl:grid-cols-[180px_minmax(0,1fr)_112px]";
const BAR_CELL = "col-span-2 row-start-2 @2xl:col-span-1 @2xl:col-start-2 @2xl:row-start-1";

export function TodayChart() {
  return (
    <div className="@container">
      <div className={ROW}>
        <p className="col-span-2 text-[17px] font-bold @2xl:col-span-1">Giờ làm</p>
        <div className={BAR_CELL}>
          <TimeAxis range={RANGE} now={NOW} nowLabel="14:30" />
        </div>
      </div>
      <ul className="mt-2">
        {PEOPLE.map(({ name, job, day, status, isProblem }) => (
          <li key={name} className={`${ROW} border-line py-3 not-first:border-t`}>
            <Person name={name} note={job} />
            <span className={`text-right text-[13px] font-medium ${isProblem ? "text-red" : day.is_working ? "text-green" : "text-soft"}`}>
              {status}
            </span>
            <div className={BAR_CELL}>
              <TimeBar day={day} range={RANGE} now={NOW} showNow />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function MenuItem({ icon, isActive, children }: { icon: IconName; isActive?: boolean; children: ReactNode }) {
  return (
    <span
      className={`flex items-center gap-2.5 rounded-[11px] px-3 py-2.5 font-medium ${isActive ? "bg-white shadow-control" : "text-soft"}`}
    >
      <Icon name={icon} />
      {children}
    </span>
  );
}

/** The owner's screen, with an employee's phone in front of it. Small screens have room for only one of them. */
export function ProductPreview() {
  return (
    <figure className="grid gap-5">
      <div className="relative flex justify-center md:block xl:pr-[250px] xl:pb-14">
        <div className="hidden overflow-hidden rounded-[22px] bg-canvas shadow-[0_0_0_1px_rgb(0_0_0/6%),0_40px_90px_-20px_rgb(20_64_35/34%)] md:block lg:grid lg:grid-cols-[210px_minmax(0,1fr)]">
          <div aria-hidden className="hidden content-start gap-1 p-4 lg:grid">
            <span className="flex items-center gap-2 px-2 pt-1 pb-5 text-[23px] leading-none font-bold tracking-[-0.03em]">
              <Mark className="size-8" />
              Kíp
            </span>
            <MenuItem icon="clock" isActive>
              Hôm nay
            </MenuItem>
            <MenuItem icon="people">Nhân viên</MenuItem>
          </div>
          <div className="grid gap-4 p-5 lg:pl-2">
            <p className="text-[22px] font-bold tracking-[-0.022em]">Hôm nay</p>
            <div className="grid grid-cols-2 gap-4">
              <div className="card grid content-center gap-2 p-5">
                <p className="flex items-center gap-2.5 font-semibold text-green">
                  <i className="live-dot size-[9px] rounded-full bg-[#34c759]" />
                  Đang trong ca
                </p>
                <p className="flex items-baseline gap-2">
                  <span className="text-[46px] leading-none font-bold tracking-[-0.04em]">2</span>
                  <span className="text-[17px] font-semibold">trên 5 người có ca</span>
                </p>
              </div>
              <div className="card grid content-center gap-3 p-5">
                <p className="font-bold">Cần để ý</p>
                <Person name="Võ Hải Đăng" note={<span className="text-red">Chưa vào ca, muộn 1 giờ 30 phút</span>} />
              </div>
            </div>
            <div className="card px-5 pt-4 pb-1">
              <TodayChart />
            </div>
          </div>
        </div>
        <div className="md:hidden xl:absolute xl:right-0 xl:bottom-0 xl:block">
          <PhonePreview />
        </div>
      </div>
      <figcaption className="text-center text-[13px] text-soft">Dữ liệu minh hoạ</figcaption>
    </figure>
  );
}

function PhonePreview() {
  return (
    <div className="w-[284px] rounded-[46px] bg-[#111113] p-[10px] text-left shadow-[0_34px_70px_-16px_rgb(0_0_0/45%)]">
      <div className="relative grid gap-5 rounded-[37px] bg-canvas px-5 pt-14 pb-7">
        <i className="absolute top-2.5 left-1/2 h-[23px] w-[80px] -translate-x-1/2 rounded-full bg-[#111113]" />
        <div>
          <p className="text-[13px] text-soft">Cà phê Sương Mai, Lê Lợi</p>
          <p className="mt-1 text-[22px] leading-[1.2] font-bold tracking-[-0.025em] text-balance">Chào Vy, sắp tới ca của bạn</p>
        </div>
        <div className="card grid gap-5 px-4 py-6">
          <div className="text-center">
            <p className="text-[60px] leading-none font-bold tracking-[-0.045em]">16:52</p>
            <p className="mt-2 text-[13px] text-soft">Thứ Năm, 31/12</p>
          </div>
          <div>
            <i className="block h-[18px] rounded-full bg-plan" />
            <p className="mt-1.5 flex justify-between text-[13px] text-soft">
              <span>17:00</span>
              <span>22:00</span>
            </p>
          </div>
        </div>
        <span className="rounded-[18px] bg-green py-4 text-center text-[19px] font-bold text-white shadow-[0_12px_26px_-10px_#1f7a35]">
          Vào ca
        </span>
      </div>
    </div>
  );
}

const WEEK: [day: string, hours: number][] = [
  ["T2", 8],
  ["T3", 8.25],
  ["T4", 6.5],
  ["T5", 8],
  ["T6", 8],
  ["T7", 4],
  ["CN", 0],
];

const formatHours = (hours: number) => hours.toLocaleString("vi-VN");

export function WeekPreview() {
  return (
    <ul aria-label="Giờ làm trong một tuần, dữ liệu minh hoạ" className="grid h-[190px] grid-cols-7 items-end gap-2 text-center text-[13px] text-soft sm:gap-4">
      {WEEK.map(([day, hours]) => (
        <li key={day} className="grid gap-2">
          <span className={hours ? "font-semibold text-ink" : ""}>{hours ? formatHours(hours) : "Nghỉ"}</span>
          <i
            aria-hidden
            className={`rounded-[10px] ${hours ? "bar-working" : "bg-fill-2"}`}
            style={{ height: Math.max(6, hours * 14) }}
          />
          {day}
        </li>
      ))}
    </ul>
  );
}

export function LeavePreview() {
  return (
    <div className="card grid gap-3.5 p-4">
      <Person name="Nguyễn Thu Hà" note="Nghỉ phép thứ Hai, 04/01" />
      <div aria-hidden className="flex gap-2 text-[14px] font-semibold">
        <span className="rounded-[10px] bg-green px-3.5 py-2 text-white">Duyệt</span>
        <span className="rounded-[10px] bg-white px-3.5 py-2 shadow-control">Từ chối</span>
      </div>
    </div>
  );
}

const FULL_TIME: [string, string] = ["08:00", "17:00"];
const MORNING: [string, string] = ["07:00", "11:00"];
const EVENING: [string, string] = ["17:00", "22:00"];

const PLANS: { name: string; type: string; days: ([string, string] | null)[] }[] = [
  { name: "Lê Minh Anh", type: "Toàn thời gian", days: [FULL_TIME, FULL_TIME, FULL_TIME, FULL_TIME, FULL_TIME, null, null] },
  { name: "Đỗ Khánh Vy", type: "Bán thời gian", days: [EVENING, null, EVENING, null, MORNING, MORNING, null] },
];

export function PlanPreview() {
  return (
    <div className="grid gap-4">
      {PLANS.map(({ name, type, days }) => (
        <div key={name} className="card grid gap-3.5 p-4 sm:p-5">
          <div className="flex items-center gap-3">
            <Avatar name={name} />
            <p className="leading-[1.35]">
              <span className="block font-semibold">{name}</span>
              <span className="block text-[13px] text-soft">{type}</span>
            </p>
          </div>
          <ul className="grid grid-cols-7 gap-1 text-center text-[11px] sm:gap-1.5 sm:text-[12px]">
            {days.map((hours, index) => (
              <li
                key={WEEK[index][0]}
                className={`grid h-[52px] content-center rounded-[9px] leading-[1.35] ${hours ? "bg-[#e0f5e5] font-semibold text-green" : "bg-fill text-soft"}`}
              >
                {hours ? hours.map((time) => <span key={time}>{time}</span>) : "Nghỉ"}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
