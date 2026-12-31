import type { WorkDay } from "@/lib/api";
import { formatMinutes } from "@/lib/attendance";

const HOUR = 3_600_000;

/** Visible part of the day, in hours after midnight. Night shifts go past 24. */
export type TimeRange = { dayStart: number; from: number; to: number };

export function rangeOf(dayStartAt: string, days: WorkDay[]): TimeRange {
  const dayStart = Date.parse(dayStartAt);
  const hours = days
    .flatMap((day) => [day.planned_start_at, day.planned_end_at, day.check_in_at, day.check_out_at])
    .filter((time) => time !== null)
    .map((time) => (Date.parse(time) - dayStart) / HOUR);
  if (hours.length === 0) return { dayStart, from: 8, to: 17 };
  const from = Math.floor(Math.min(...hours));
  return { dayStart, from, to: Math.max(from + 9, Math.ceil(Math.max(...hours))) };
}

/** Position in percent, kept inside the visible range. */
function position(time: number, { dayStart, from, to }: TimeRange): number {
  const percent = (((time - dayStart) / HOUR - from) / (to - from)) * 100;
  return Math.min(100, Math.max(0, percent));
}

function isVisible(time: number, { dayStart, from, to }: TimeRange): boolean {
  return time >= dayStart + from * HOUR && time <= dayStart + to * HOUR;
}

const hourLabel = (hour: number) => `${String(((hour % 24) + 24) % 24).padStart(2, "0")}:00`;

type AxisProps = { range: TimeRange; now?: number; nowLabel?: string };

/** Hour labels above the bars. Both only repeat what the text says, so screen readers skip them. */
export function TimeAxis({ range, now, nowLabel }: AxisProps) {
  const span = range.to - range.from;
  const step = span > 12 ? 3 : 2;
  const first = Math.ceil(range.from / step) * step;
  const marks = Array.from({ length: Math.floor((range.to - first) / step) + 1 }, (_, index) => first + index * step);
  const nowAt = now !== undefined && isVisible(now, range) ? position(now, range) : null;

  return (
    <div aria-hidden className="relative h-5 text-[12px] text-soft tabular-nums">
      {marks.map((hour) => {
        const at = position(range.dayStart + hour * HOUR, range);
        // Too close to the current time: the two labels would overlap
        const isCovered = nowAt !== null && Math.abs(at - nowAt) < 13;
        return (
          <span key={hour} className={`absolute -translate-x-1/2 ${isCovered ? "invisible" : ""}`} style={{ left: `${at}%` }}>
            {hourLabel(hour)}
          </span>
        );
      })}
      {nowAt !== null && (
        <span
          className="absolute -translate-x-1/2 rounded-[7px] bg-ink px-1.5 font-semibold text-white"
          style={{ left: `${nowAt}%` }}
        >
          {nowLabel}
        </span>
      )}
    </div>
  );
}

type BarProps = { day: WorkDay; range: TimeRange; now: number; showNow: boolean };

/** Grey = planned, green = worked, striped red = should have been there but was not. */
export function TimeBar({ day, range, now, showNow }: BarProps) {
  const time = (text: string | null) => (text ? Date.parse(text) : null);
  const [start, end, arrived, left] = [
    time(day.planned_start_at),
    time(day.planned_end_at),
    time(day.check_in_at),
    time(day.check_out_at),
  ];
  const until = left ?? (day.is_working ? now : arrived);
  const style = (from: number, to: number) => {
    const at = position(from, range);
    return { left: `${at}%`, width: `${Math.max(0, position(to, range) - at)}%` };
  };
  // Not there yet, or came late
  const missedUntil = arrived === null ? Math.min(now, end ?? now) : arrived;
  const hasMissed = start !== null && missedUntil > start && (arrived === null || day.late_minutes > 0);

  return (
    <div aria-hidden className="relative h-[30px]">
      {start !== null && end !== null && (
        <i className="absolute inset-y-0 rounded-[10px] bg-plan" style={style(start, end)} />
      )}
      {hasMissed && (
        <i className="absolute inset-y-0 rounded-[10px] bar-missed" style={style(start, missedUntil)} />
      )}
      {arrived !== null && until !== null && (
        <span
          className={`@container absolute inset-y-0 flex min-w-2.5 items-center overflow-hidden rounded-[10px] text-[12px] font-semibold whitespace-nowrap not-italic ${
            day.is_working ? "bar-working text-[#06320f]" : "bg-[#cdebd5] text-[#1f6b35]"
          }`}
          style={style(arrived, Math.max(arrived, until))}
        >
          {/* Short bars have no room for the text */}
          {day.worked_minutes > 0 && (
            <span className="hidden px-2.5 @[100px]:inline">{formatMinutes(day.worked_minutes)}</span>
          )}
        </span>
      )}
      {showNow && isVisible(now, range) && (
        <i className="absolute -inset-y-1 w-0.5 rounded-full bg-ink @2xl:-inset-y-4" style={{ left: `${position(now, range)}%` }} />
      )}
    </div>
  );
}
