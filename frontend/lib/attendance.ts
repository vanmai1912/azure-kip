import type { WorkDay } from "@/lib/api";

const MINUTE = 60_000;

export function formatTime(time: string | number, timeZone: string): string {
  return new Date(time).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone });
}

export function formatMinutes(total: number): string {
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (!hours) return `${minutes} phút`;
  return minutes ? `${hours} giờ ${minutes} phút` : `${hours} giờ`;
}

/** Calendar dates are plain "YYYY-MM-DD" text, so the browser's timezone never shifts them. */
export function shiftDate(date: string, days: number): string {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}

/** A date typed into the address bar: anything unreadable counts as "today". */
export function parseDate(text: string | null): string | null {
  if (!text || !/^20\d\d-\d\d-\d\d$/.test(text) || Number.isNaN(Date.parse(text))) return null;
  // "2026-02-31" would roll over to March
  return shiftDate(text, 0) === text ? text : null;
}

export function formatDate(date: string): string {
  const text = new Date(`${date}T00:00:00Z`).toLocaleDateString("vi-VN", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    timeZone: "UTC",
  });
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function dateIn(timeZone: string, now: number): string {
  // Swedish dates are written YYYY-MM-DD
  return new Date(now).toLocaleDateString("sv-SE", { timeZone });
}

export type DayState = "off" | "upcoming" | "missing" | "absent" | "working" | "forgot" | "done";

export type DayStatus = { state: DayState; label: string; detail: string; tone: "plain" | "quiet" | "problem" };

function minutesSince(time: string, now: number): number {
  return Math.floor((now - Date.parse(time)) / MINUTE);
}

export function plannedText(day: WorkDay, timeZone: string): string {
  if (!day.planned_start_at || !day.planned_end_at) return "Không có ca";
  return `${formatTime(day.planned_start_at, timeZone)} – ${formatTime(day.planned_end_at, timeZone)}`;
}

/** What to say about someone's day, for the manager's list. */
export function dayStatus(day: WorkDay, now: number, timeZone: string): DayStatus {
  const { planned_start_at: start, planned_end_at: end, check_in_at: arrived, check_out_at: left } = day;

  if (!arrived) {
    if (!start || !end) return { state: "off", label: "Không có ca", detail: "", tone: "quiet" };
    const waited = minutesSince(start, now);
    if (waited < 1) {
      return { state: "upcoming", label: "Chưa tới giờ", detail: `Vào lúc ${formatTime(start, timeZone)}`, tone: "quiet" };
    }
    if (now < Date.parse(end)) {
      return { state: "missing", label: "Chưa đến", detail: `Trễ ${formatMinutes(waited)}`, tone: "problem" };
    }
    return { state: "absent", label: "Vắng", detail: "Không chấm công", tone: "problem" };
  }

  const outside = start ? "" : ", ngoài lịch";
  if (!left && !day.is_working) {
    return { state: "forgot", label: "Quên tan ca", detail: `Vào ${formatTime(arrived, timeZone)}`, tone: "problem" };
  }
  const problems = [
    day.late_minutes > 0 && `muộn ${formatMinutes(day.late_minutes)}`,
    day.early_minutes > 0 && `về sớm ${formatMinutes(day.early_minutes)}`,
  ].filter((text) => text !== false);
  const label = problems.join(", ") || (left ? "đã xong ca" : "đang làm");
  return {
    state: left ? "done" : "working",
    label: label.charAt(0).toUpperCase() + label.slice(1),
    detail: left
      ? `${formatTime(arrived, timeZone)} – ${formatTime(left, timeZone)}${outside}`
      : `Vào ${formatTime(arrived, timeZone)}${outside}`,
    tone: problems.length > 0 ? "problem" : "plain",
  };
}

export type DayFilter = "all" | "on_time" | "late" | "early";

/** "On time" = arrived on time and, once finished, also left on time. */
export function matchesFilter(day: WorkDay, filter: DayFilter): boolean {
  if (filter === "all") return true;
  if (filter === "late") return day.late_minutes > 0;
  if (filter === "early") return day.early_minutes > 0;
  return Boolean(day.check_in_at && day.planned_start_at) && !day.late_minutes && !day.early_minutes;
}
