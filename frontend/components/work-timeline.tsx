import type { WorkDay } from "@/lib/api";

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

/** Hour labels above the bars. The bars only repeat what the text says, so screen readers skip them. */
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
        <span className="absolute -translate-x-1/2 font-semibold text-ink" style={{ left: `${nowAt}%` }}>
          {nowLabel}
        </span>
      )}
    </div>
  );
}

type BarProps = { day: WorkDay; range: TimeRange; now: number; showNow: boolean; thick?: boolean };

/** Grey = planned, green = worked. */
export function TimeBar({ day, range, now, showNow, thick }: BarProps) {
  const size = thick ? "h-4" : "h-2.5";
  const style = (start: number, end: number) => {
    const left = position(start, range);
    return { left: `${left}%`, width: `${position(end, range) - left}%` };
  };
  const arrived = day.check_in_at ? Date.parse(day.check_in_at) : null;
  const until = day.check_out_at ? Date.parse(day.check_out_at) : day.is_working ? now : arrived;

  return (
    <div aria-hidden className="relative h-full min-h-4">
      <div className={`absolute inset-x-0 top-1/2 -translate-y-1/2 ${size}`}>
        {day.planned_start_at && day.planned_end_at && (
          <i
            className="absolute inset-y-0 rounded-full bg-fill-2"
            style={style(Date.parse(day.planned_start_at), Date.parse(day.planned_end_at))}
          />
        )}
        {arrived !== null && until !== null && (
          <i
            className={`absolute inset-y-0 rounded-full bg-[#34c759] ${thick ? "min-w-4" : "min-w-2.5"}`}
            style={style(arrived, Math.max(arrived, until))}
          />
        )}
      </div>
      {showNow && isVisible(now, range) && (
        <i className="absolute inset-y-0 w-px bg-ink/60" style={{ left: `${position(now, range)}%` }} />
      )}
    </div>
  );
}
