"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useState } from "react";

import { useWorkplace, WorkplaceName, WorkplaceNotFound } from "@/components/current-workplace";
import { Button, PageTitle } from "@/components/ui";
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
import { errorMessage } from "@/lib/messages";
import { workplacePath } from "@/lib/workplace";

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
      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-4">
          <p className="text-red">{errorMessage(error)}</p>
          <Button type="button" onClick={refresh}>
            Thử lại
          </Button>
        </div>
      )}
      {data && !(error && isOtherDay) && (
        <div className={`grid grid-cols-1 gap-6 ${isOtherDay ? "opacity-40" : ""}`}>
          <DayBoard board={data} now={now} workplace={workplace} />
        </div>
      )}
    </>
  );
}

type Entry = { row: BoardRow; status: DayStatus };

/** People in the order their day starts; those without a shift are only counted. */
function sortedEntries(board: Board, now: number): Entry[] {
  const startOf = ({ day }: BoardRow) => Date.parse(day.planned_start_at ?? day.check_in_at ?? "");
  return board.rows
    .map((row) => ({ row, status: dayStatus(row.day, now, board.timezone) }))
    .filter(({ status }) => status.state !== "off")
    .sort((a, b) => startOf(a.row) - startOf(b.row));
}

function headline(entries: Entry[], when: "past" | "today" | "future"): string {
  if (when === "future") return entries.length ? `${entries.length} người có ca` : "Chưa ai có ca";
  if (when === "today") {
    const working = entries.filter(({ status }) => status.state === "working").length;
    return working ? `${working} người đang trong ca` : "Chưa có ai trong ca";
  }
  const came = entries.filter(({ row }) => row.day.check_in_at).length;
  return came ? `${came} người đi làm` : "Không có ai đi làm";
}

const COUNTED: [state: DayState, text: string][] = [
  ["missing", "chưa đến"],
  ["absent", "vắng"],
  ["forgot", "quên tan ca"],
];

function summary(entries: Entry[], offCount: number): string {
  const parts = COUNTED.map(([state, text]) => {
    const count = entries.filter(({ status }) => status.state === state).length;
    return count > 0 && `${count} người ${text}`;
  });
  return [...parts, offCount > 0 && `${offCount} người không có ca`].filter(Boolean).join(", ");
}

const FILTERS: [value: DayFilter, label: string][] = [
  ["all", "Tất cả"],
  ["on_time", "Đúng giờ"],
  ["late", "Đi muộn"],
  ["early", "Về sớm"],
];

const ROW =
  "grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 lg:grid-cols-[minmax(200px,260px)_minmax(0,1fr)_170px] lg:gap-x-8";
const BAR_CELL = "col-span-2 row-start-2 lg:col-span-1 lg:col-start-2 lg:row-start-1";

function DayBoard({ board, now, workplace }: { board: Board; now: number; workplace: Workplace }) {
  const [filter, setFilter] = useState<DayFilter>("all");
  const { rows, timezone, work_date: date } = board;
  const today = dateIn(timezone, now);
  const when = date === today ? "today" : date < today ? "past" : "future";

  const entries = sortedEntries(board, now);
  const shown = when === "future" ? entries : entries.filter(({ row }) => matchesFilter(row.day, filter));
  const range = rangeOf(board.day_start_at, entries.map(({ row }) => row.day));
  const nowLabel = formatTime(now, timezone);

  return (
    <>
      <header className="grid gap-1">
        <WorkplaceName workplace={workplace} />
        <PageTitle>{headline(entries, when)}</PageTitle>
        <p className="text-[17px] text-soft empty:hidden">{summary(entries, rows.length - entries.length)}</p>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <DateSwitch workplace={workplace} date={date} today={today} />
        {entries.length > 0 && when !== "future" && (
          <div role="group" aria-label="Lọc nhân viên" className="flex max-w-full overflow-x-auto rounded-[11px] bg-fill-2 p-0.5">
            {FILTERS.map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
                className="cursor-pointer rounded-[9px] px-3 py-1.5 text-[14px] whitespace-nowrap aria-pressed:bg-white aria-pressed:font-semibold"
              >
                {label}{" "}
                {value !== "all" && (
                  <span className="text-soft">{entries.filter(({ row }) => matchesFilter(row.day, value)).length}</span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {rows.length === 0 && <p>Chi nhánh này chưa có nhân viên.</p>}
      {entries.length > 0 && shown.length === 0 && <p>Không có ai trong nhóm này.</p>}
      {shown.length > 0 && (
        <div>
          <div className={`${ROW} pb-2`}>
            <div className="col-span-2 lg:col-span-1 lg:col-start-2">
              <TimeAxis range={range} now={when === "today" ? now : undefined} nowLabel={nowLabel} />
            </div>
          </div>
          <ul>
            {shown.map(({ row, status }) => (
              <li key={row.employment_id} className={`${ROW} border-t border-fill-2`}>
                <div className="flex min-w-0 items-center gap-3 pt-3 lg:py-3">
                  <Initials name={row.full_name} />
                  <div className="min-w-0 leading-[1.35]">
                    <p className="truncate font-medium">{row.full_name}</p>
                    <p className="text-[13px] text-soft">
                      {[row.job_title, plannedText(row.day, timezone)].filter(Boolean).join(", ")}
                    </p>
                  </div>
                </div>
                <div className={`${BAR_CELL} py-2 lg:py-0`}>
                  <TimeBar day={row.day} range={range} now={now} showNow={when === "today"} />
                </div>
                <div className="self-center pt-3 text-right leading-[1.35] lg:col-start-3 lg:py-3 lg:text-left">
                  <p className={`font-medium ${status.tone === "problem" ? "text-red" : ""}`}>{status.label}</p>
                  <p className="text-[13px] text-soft">{status.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

/** Vietnamese names end with the given name, so take the last two words. */
function Initials({ name }: { name: string }) {
  const letters = name
    .split(/\s+/)
    .slice(-2)
    .map((word) => word.charAt(0).toUpperCase());
  return (
    <span
      aria-hidden
      className="grid size-9 shrink-0 place-items-center rounded-full bg-fill-2 text-[13px] font-medium text-soft"
    >
      {letters}
    </span>
  );
}

const ARROW = "grid size-8 place-items-center rounded-full bg-fill text-[18px] leading-none hover:bg-fill-2";

function DateSwitch({ workplace, date, today }: { workplace: Workplace; date: string; today: string }) {
  const base = workplacePath(workplace);
  const pathTo = (target: string) => (target === today ? base : `${base}&date=${target}`);
  return (
    <nav aria-label="Chọn ngày" className="flex items-center gap-3">
      <Link href={pathTo(shiftDate(date, -1))} replace scroll={false} aria-label="Ngày trước" className={ARROW}>
        ‹
      </Link>
      <span className="min-w-[9.5em] text-center font-semibold">{formatDate(date)}</span>
      <Link href={pathTo(shiftDate(date, 1))} replace scroll={false} aria-label="Ngày sau" className={ARROW}>
        ›
      </Link>
      {date !== today && (
        <Link href={base} replace scroll={false} className="text-green underline-offset-3 hover:underline">
          Về hôm nay
        </Link>
      )}
    </nav>
  );
}
