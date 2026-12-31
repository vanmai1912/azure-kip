import type { Assignment, AssignmentInput, Employee, EmployeeInput, EmploymentType, Shift, WorkSchedule } from "@/lib/api";

export const EMPLOYMENT_TYPES: { value: EmploymentType; label: string }[] = [
  { value: "full_time", label: "Toàn thời gian" },
  { value: "part_time", label: "Bán thời gian" },
];

export const GENDERS: [string, string][] = [
  ["female", "Nữ"],
  ["male", "Nam"],
  ["other", "Khác"],
];

export const WEEKDAYS = [
  { value: 1, short: "T2", label: "Thứ Hai" },
  { value: 2, short: "T3", label: "Thứ Ba" },
  { value: 3, short: "T4", label: "Thứ Tư" },
  { value: 4, short: "T5", label: "Thứ Năm" },
  { value: 5, short: "T6", label: "Thứ Sáu" },
  { value: 6, short: "T7", label: "Thứ Bảy" },
  { value: 7, short: "CN", label: "Chủ Nhật" },
];

export const employmentLabel = (type: EmploymentType) =>
  EMPLOYMENT_TYPES.find(({ value }) => value === type)?.label ?? "";

/** "08:00:00" to "08:00" */
export const clockTime = (time: string) => time.slice(0, 5);

export const hoursText = (item: { start_time: string; end_time: string }) =>
  `${clockTime(item.start_time)} – ${clockTime(item.end_time)}`;

/** "2026-12-31" to "31/12/2026" */
export const formatDay = (date: string) => date.split("-").reverse().join("/");

export const formatMoney = (amount: string) => `${Number(amount).toLocaleString("vi-VN")} đ`;

/** Runs of days become "T2 – T6"; the rest are listed one by one. */
export function weekdaysText(weekdays: number[]): string {
  const sorted = [...weekdays].sort((a, b) => a - b);
  const runs: number[][] = [];
  for (const day of sorted) {
    const run = runs.at(-1);
    if (run && run.at(-1) === day - 1) run.push(day);
    else runs.push([day]);
  }
  const name = (day: number) => WEEKDAYS[day - 1].short;
  return runs
    .flatMap((run) => (run.length > 2 ? [`${name(run[0])} – ${name(run[run.length - 1])}`] : run.map(name)))
    .join(", ");
}

/** One line for a schedule in a list, for example "Giờ hành chính (T2 – T6, 08:00 – 17:00)". */
export function scheduleText(schedule: WorkSchedule): string {
  const hours = [...new Set(schedule.days.map(hoursText))];
  const days = weekdaysText(schedule.days.map(({ weekday }) => weekday));
  return `${schedule.name} (${hours.length === 1 ? `${days}, ${hours[0]}` : days})`;
}

/** Keeps both answers, so switching the type back and forth loses nothing. */
export type HoursChoice = { type: EmploymentType; scheduleId: number | null; shifts: Record<number, Shift["id"]> };

export const NO_HOURS: HoursChoice = { type: "full_time", scheduleId: null, shifts: {} };

export function toHoursChoice(employee: Employee, assignment?: Assignment): HoursChoice {
  const shifts: HoursChoice["shifts"] = {};
  for (const day of assignment?.days ?? []) {
    if (day.shift_id !== null) shifts[day.weekday] = day.shift_id;
  }
  return { type: employee.employment_type, scheduleId: assignment?.schedule_id ?? null, shifts };
}

export function toAssignmentInput({ type, scheduleId, shifts }: HoursChoice): AssignmentInput {
  if (type === "full_time") return { employment_type: type, schedule_id: scheduleId, shifts: [] };
  return {
    employment_type: type,
    schedule_id: null,
    shifts: Object.entries(shifts).map(([weekday, shift_id]) => ({ weekday: Number(weekday), shift_id })),
  };
}

/** Reads the fields drawn by EmployeeFields. Empty boxes are sent as null. */
export function readEmployee(data: FormData): EmployeeInput {
  const text = (name: keyof EmployeeInput) => String(data.get(name) ?? "").trim();
  const optional = (name: keyof EmployeeInput) => text(name) || null;
  return {
    full_name: text("full_name"),
    phone: optional("phone"),
    date_of_birth: optional("date_of_birth"),
    gender: optional("gender"),
    id_number: optional("id_number"),
    address: optional("address"),
    branch_id: Number(text("branch_id")),
    job_title_id: Number(text("job_title_id")) || null,
    started_on: text("started_on"),
    probation_ends_on: optional("probation_ends_on"),
    contract_ends_on: optional("contract_ends_on"),
    // "8.000.000" is how people write it
    salary: text("salary").replace(/[.,\s]/g, "") || null,
  };
}

/** For searching: "Đặng Văn Khôi" matches "dang khoi". */
export function searchable(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase();
}
