"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useState } from "react";

import { useWorkplace, WorkplaceNotFound } from "@/components/current-workplace";
import { Icon } from "@/components/icons";
import {
  Avatar,
  ButtonLink,
  EmptyState,
  ErrorNotice,
  PageSkeleton,
  PageTitle,
  Person,
  Segmented,
  TEXT_LINK,
  WithIcon,
} from "@/components/ui";
import { rangeOf, TimeAxis, TimeBar } from "@/components/work-timeline";
import { useLiveData, useServerMinute } from "@/hooks/use-live-data";
import { getBoard, type Board, type BoardRow, type Workplace } from "@/lib/api";
import {
  dateIn,
  dayStatus,
  formatDate,
  formatTime,
  matchesFilter,
  parseDate,
  plannedText,
  shiftDate,
  type DayFilter,
  type DayState,
  type DayStatus,
} from "@/lib/attendance";
import { employeesPath, workplacePath } from "@/lib/workplace";

export function TodayBoard() {
  const workplace = useWorkplace("owner");
  if (!workplace) return <WorkplaceNotFound />;
  // The key keeps one branch's people from showing under another branch's name
  return <BranchBoard key={workplace.branch_id} workplace={workplace} />;
}

function BranchBoard({ workplace }: { workplace: Workplace }) {
  const { company_id: companyId, branch_id: branchId } = workplace;
  const date = parseDate(useSearchParams().get("date"));
  const load = useCallback(() => getBoard(companyId, branchId, date), [companyId, branchId, date]);
  const { data, error, clockOffset, refresh } = useLiveData(load);
  const now = useServerMinute(clockOffset);
  // Moving to another day keeps the old list, dimmed, until the new one arrives
  const isOtherDay = data !== null && date !== null && data.work_date !== date;

  return (
    <>
      {error && <ErrorNotice error={error} onRetry={refresh} />}
      {!data && !error && <PageSkeleton />}
      {data && !(error && isOtherDay) && (
        <div className={`grid grid-cols-1 gap-[18px] ${isOtherDay ? "opacity-40" : ""}`}>
          <DayBoard board={data} now={now} workplace={workplace} />
        </div>
      )}
    </>
  );
}

type When = "past" | "today" | "future";
type Entry = { row: BoardRow; status: DayStatus };

/** People in the order their day starts; those without a shift are listed apart. */
function sortedEntries(board: Board, now: number): Entry[] {
  const startOf = ({ day }: BoardRow) => Date.parse(day.planned_start_at ?? day.check_in_at ?? "");
  return board.rows
    .map((row) => ({ row, status: dayStatus(row.day, now, board.timezone) }))
    .filter(({ status }) => status.state !== "off")
    .sort((a, b) => startOf(a.row) - startOf(b.row));
}

const NOBODY_PLANNED: Record<When, string> = {
  past: "Ngày này không ai có lịch làm",
  today: "Hôm nay không ai có lịch làm",
  future: "Ngày này chưa ai có lịch làm",
};

const FILTERS: [value: DayFilter, label: string][] = [
  ["all", "Tất cả"],
  ["on_time", "Đúng giờ"],
  ["late", "Đi muộn"],
  ["early", "Về sớm"],
];

function DayBoard({ board, now, workplace }: { board: Board; now: number; workplace: Workplace }) {
  const [filter, setFilter] = useState<DayFilter>("all");
  const { rows, timezone, work_date: date } = board;
  const today = dateIn(timezone, now);
  const when = date === today ? "today" : date < today ? "past" : "future";

  const entries = sortedEntries(board, now);
  const withShift = new Set(entries.map(({ row }) => row));
  const offRows = rows.filter((row) => !withShift.has(row));
  const shown = when === "future" ? entries : entries.filter(({ row }) => matchesFilter(row.day, filter));

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <PageTitle>{when === "today" ? "Hôm nay" : formatDate(date)}</PageTitle>
        <DateSwitch workplace={workplace} date={date} today={today} />
      </header>

      {rows.length === 0 && (
        <EmptyState
          title="Giờ làm của mọi người sẽ hiện ở đây"
          text="Thêm nhân viên và đặt giờ làm cho họ. Khi họ bấm vào ca, bạn thấy ngay ai đang làm, ai đến muộn."
        >
          <ButtonLink primary href={employeesPath(workplace, "/new")}>
            <WithIcon icon="plus">Thêm nhân viên</WithIcon>
          </ButtonLink>
        </EmptyState>
      )}
      {rows.length > 0 && entries.length === 0 && (
        <EmptyState
          title={NOBODY_PLANNED[when]}
          text="Ai có lịch làm trong ngày sẽ hiện ở đây, kèm giờ vào và giờ ra. Mở từng người bên dưới để đặt hoặc đổi lịch."
        />
      )}
      {entries.length > 0 && (
        <>
          <div className={`grid grid-cols-1 gap-[18px] ${when === "future" ? "" : "xl:grid-cols-[1.25fr_1fr]"}`}>
            <Summary entries={entries} when={when} timezone={timezone} offCount={offRows.length} />
            {when !== "future" && <Attention entries={entries} workplace={workplace} when={when} />}
          </div>
          <section className="@container card px-4 pt-4 pb-2 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[17px] font-bold">Giờ làm</h2>
              {when !== "future" && (
                <Segmented
                  label="Lọc nhân viên"
                  value={filter}
                  onChange={setFilter}
                  choices={FILTERS.map(([value, label]) => ({
                    value,
                    label,
                    count: value === "all" ? undefined : entries.filter(({ row }) => matchesFilter(row.day, value)).length,
                  }))}
                />
              )}
            </div>
            {shown.length === 0 ? (
              <p className="py-12 text-center text-soft">Không có ai trong nhóm này.</p>
            ) : (
              <Timeline board={board} entries={entries} shown={shown} now={now} when={when} workplace={workplace} />
            )}
          </section>
        </>
      )}
      {offRows.length > 0 && <OffList rows={offRows} workplace={workplace} />}
    </>
  );
}

/** The main number of the day and who it is about. */
function Summary({
  entries,
  when,
  timezone,
  offCount,
}: {
  entries: Entry[];
  when: When;
  timezone: string;
  offCount: number;
}) {
  const people = {
    today: entries.filter(({ status }) => status.state === "working"),
    past: entries.filter(({ row }) => row.day.check_in_at),
    future: entries,
  }[when];
  const label = { today: "Đang trong ca", past: "Đã đi làm", future: "Có lịch làm" }[when];
  const total = when === "future" ? entries.length + offCount : entries.length;
  const coming = entries.filter(({ status }) => status.state === "upcoming");
  const more = people.length - PILE_SIZE;

  return (
    <section className="card flex flex-wrap items-center justify-between gap-x-6 gap-y-5 p-6">
      <div className="grid gap-2.5">
        <h2 className={`flex items-center gap-2.5 font-semibold ${when === "today" && people.length ? "text-green" : "text-soft"}`}>
          {when === "today" && people.length > 0 && <i className="live-dot size-[9px] rounded-full bg-[#34c759]" />}
          {label}
        </h2>
        <p className="flex items-baseline gap-2.5">
          <span className="text-[60px] leading-none font-bold tracking-[-0.04em]">{people.length}</span>
          <span className="text-[21px] font-semibold tracking-[-0.02em]">
            trên {total} người{when === "future" ? "" : " có ca"}
          </span>
        </p>
        <p className="text-soft">
          {coming.length > 0
            ? `${coming.length} người ${when === "today" ? "sắp vào ca" : "có ca"}, sớm nhất lúc ${formatTime(coming[0].row.day.planned_start_at!, timezone)}`
            : when === "today"
              ? "Không còn ai sắp vào ca"
              : `${entries.length - people.length} người không chấm công`}
        </p>
      </div>
      {people.length > 0 && (
        <div aria-hidden className="flex [&>*]:border-[3px] [&>*]:border-white [&>*+*]:-ml-3">
          {people.slice(0, PILE_SIZE).map(({ row }) => (
            <Avatar key={row.employment_id} name={row.full_name} size="medium" />
          ))}
          {more > 0 && (
            <span className="grid size-[46px] place-items-center rounded-full bg-fill-2 text-[14px] font-semibold text-soft">
              +{more}
            </span>
          )}
        </div>
      )}
    </section>
  );
}

const PILE_SIZE = 6;
const ATTENTION_SIZE = 3;

/** Missing people first: they are the ones the owner can still do something about. */
const URGENCY: Partial<Record<DayState, number>> = { missing: 0, absent: 1, forgot: 2 };

function Attention({ entries, workplace, when }: { entries: Entry[]; workplace: Workplace; when: When }) {
  const problems = entries
    .filter(({ status }) => status.tone === "problem")
    .sort((a, b) => (URGENCY[a.status.state] ?? 3) - (URGENCY[b.status.state] ?? 3));
  const more = problems.length - ATTENTION_SIZE;

  return (
    <section className="card grid content-center gap-3.5 px-6 py-5">
      <h2 className="text-[17px] font-bold">Cần để ý</h2>
      {problems.length === 0 ? (
        <p className="flex items-center gap-2 text-soft">
          <Icon name="check" className="size-5 text-green" />
          {when === "today" ? "Đến giờ này mọi người đều ổn." : "Không ai vắng, đi muộn hay về sớm."}
        </p>
      ) : (
        <ul className="grid gap-3">
          {problems.slice(0, ATTENTION_SIZE).map(({ row, status }) => (
            <li key={row.employment_id} className="flex items-center justify-between gap-3">
              <Person
                name={row.full_name}
                note={
                  <span className="text-red">
                    {status.label}, {status.detail.charAt(0).toLowerCase() + status.detail.slice(1)}
                  </span>
                }
              >
                <Link href={employeesPath(workplace, `/${row.employment_id}`)} className="hover:underline">
                  {row.full_name}
                </Link>
              </Person>
              {status.state === "missing" && row.phone && (
                <a
                  href={`tel:${row.phone.replace(/[^+\d]/g, "")}`}
                  aria-label={`Gọi ${row.full_name}`}
                  className="flex shrink-0 items-center gap-1.5 rounded-[10px] bg-fill px-3 py-2 font-semibold hover:bg-fill-2"
                >
                  <WithIcon icon="phone">Gọi</WithIcon>
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
      {more > 0 && <p className="text-[13px] text-soft">và {more} người khác trong bảng bên dưới</p>}
    </section>
  );
}

// Sized by the card, because the menu on the left takes a part of the screen
const ROW =
  "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 @2xl:grid-cols-[minmax(170px,230px)_minmax(0,1fr)_150px] @2xl:gap-x-6";
const BAR_CELL = "col-span-2 row-start-2 @2xl:col-span-1 @2xl:col-start-2 @2xl:row-start-1";

type TimelineProps = {
  board: Board;
  /** Everyone, so the hours above stay the same while filtering. */
  entries: Entry[];
  shown: Entry[];
  now: number;
  when: When;
  workplace: Workplace;
};

function Timeline({ board, entries, shown, now, when, workplace }: TimelineProps) {
  const { timezone } = board;
  const range = rangeOf(board.day_start_at, entries.map(({ row }) => row.day));
  return (
    <>
      <div className={`${ROW} pt-5 pb-2.5`}>
        <div className={BAR_CELL}>
          <TimeAxis range={range} now={when === "today" ? now : undefined} nowLabel={formatTime(now, timezone)} />
        </div>
      </div>
      <ul>
        {shown.map(({ row, status }) => (
          <li key={row.employment_id} className={`${ROW} border-t border-line py-3`}>
            <Person name={row.full_name} note={[plannedText(row.day, timezone), row.job_title].filter(Boolean).join(", ")}>
              <Link href={employeesPath(workplace, `/${row.employment_id}`)} className="hover:underline">
                {row.full_name}
              </Link>
            </Person>
            <div className={`${BAR_CELL} pt-2.5 @2xl:pt-0`}>
              <TimeBar day={row.day} range={range} now={now} showNow={when === "today"} />
            </div>
            <div className="text-right leading-[1.35] @2xl:col-start-3 @2xl:text-left">
              <p className={`font-semibold ${status.tone === "problem" ? "text-red" : ""}`}>{status.label}</p>
              <p className="text-[13px] text-soft">{status.detail}</p>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

function OffList({ rows, workplace }: { rows: BoardRow[]; workplace: Workplace }) {
  return (
    <section className="card grid gap-4 p-6">
      <h2 className="text-[17px] font-bold">
        Không có ca <span className="font-medium text-soft">{rows.length}</span>
      </h2>
      <ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {rows.map((row) => (
          <li key={row.employment_id} className="min-w-0">
            <Person name={row.full_name} note={row.job_title}>
              <Link href={employeesPath(workplace, `/${row.employment_id}`)} className="hover:underline">
                {row.full_name}
              </Link>
            </Person>
          </li>
        ))}
      </ul>
    </section>
  );
}

const ARROW = "grid size-9 place-items-center rounded-[8px] hover:bg-fill";

function DateSwitch({ workplace, date, today }: { workplace: Workplace; date: string; today: string }) {
  const base = workplacePath(workplace);
  const pathTo = (target: string) => (target === today ? base : `${base}&date=${target}`);
  return (
    <nav aria-label="Chọn ngày" className="flex items-center gap-4">
      {date !== today && (
        <Link href={base} replace scroll={false} className={`font-medium ${TEXT_LINK}`}>
          Về hôm nay
        </Link>
      )}
      <div className="flex items-center rounded-[11px] bg-white p-[3px] shadow-control">
        <Link href={pathTo(shiftDate(date, -1))} replace scroll={false} aria-label="Ngày trước" className={ARROW}>
          <Icon name="left" />
        </Link>
        <span className="min-w-[9.2em] text-center font-semibold">{formatDate(date)}</span>
        <Link href={pathTo(shiftDate(date, 1))} replace scroll={false} aria-label="Ngày sau" className={ARROW}>
          <Icon name="right" />
        </Link>
      </div>
    </nav>
  );
}
