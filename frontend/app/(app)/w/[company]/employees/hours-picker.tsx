"use client";

import { Segmented, SelectField, TextButton } from "@/components/ui";
import type { Shift, WorkSchedule } from "@/lib/api";
import { EMPLOYMENT_TYPES, hoursText, scheduleText, WEEKDAYS, type HoursChoice } from "@/lib/employees";
import type { FieldMessages } from "@/lib/field-messages";

type Props = {
  value: HoursChoice;
  onChange: (value: HoursChoice) => void;
  schedules: WorkSchedule[];
  shifts: Shift[];
  onAddSchedule: () => void;
  onAddShift: () => void;
  errors: FieldMessages;
};

/** Full-time: one weekly schedule. Part-time: a shift for each weekday. */
export function HoursPicker({ value, onChange, schedules, shifts, onAddSchedule, onAddShift, errors }: Props) {
  return (
    <div className="grid content-start gap-5">
      <Segmented
        label="Loại hình làm việc"
        value={value.type}
        onChange={(type) => onChange({ ...value, type })}
        choices={EMPLOYMENT_TYPES}
      />
      {value.type === "full_time" ? (
        <div className="grid max-w-[520px] content-start justify-items-start gap-1.5 *:first:w-full">
          <SelectField
            label="Lịch cố định"
            name="schedule_id"
            emptyLabel="Chưa xếp lịch"
            options={schedules.map((schedule) => [String(schedule.id), scheduleText(schedule)])}
            value={value.scheduleId ?? ""}
            onChange={(event) => onChange({ ...value, scheduleId: Number(event.target.value) || null })}
            error={errors.schedule_id}
          />
          <TextButton onClick={onAddSchedule}>Thêm lịch cố định</TextButton>
        </div>
      ) : (
        <div className="grid justify-items-start gap-4">
          {shifts.length > 0 ? (
            <ShiftTable value={value} onChange={onChange} shifts={shifts} />
          ) : (
            <p className="text-soft">Công ty chưa có ca nào. Thêm ca trước, rồi chọn thứ cho từng ca.</p>
          )}
          {errors.shifts && <p className="text-[13px] text-red">{errors.shifts}</p>}
          <TextButton onClick={onAddShift}>Thêm ca</TextButton>
        </div>
      )}
    </div>
  );
}

const DAY =
  "size-10 shrink-0 cursor-pointer rounded-full bg-fill text-[13px] hover:bg-fill-2 aria-pressed:bg-ink aria-pressed:font-semibold aria-pressed:text-white";

function ShiftTable({ value, onChange, shifts }: Pick<Props, "value" | "onChange" | "shifts">) {
  function toggle(weekday: number, shiftId: number) {
    const next = { ...value.shifts };
    // One shift a day: choosing another one moves the day
    if (next[weekday] === shiftId) delete next[weekday];
    else next[weekday] = shiftId;
    onChange({ ...value, shifts: next });
  }

  return (
    <div className="grid gap-4">
      <p className="text-[13px] text-soft">Chọn thứ cho từng ca. Mỗi ngày làm một ca.</p>
      {shifts.map((shift) => (
        <div
          key={shift.id}
          role="group"
          aria-label={shift.name}
          className="grid gap-x-8 gap-y-2 sm:grid-cols-[150px_auto] sm:items-center"
        >
          <div className="leading-[1.35]">
            <p className="font-medium">{shift.name}</p>
            <p className="text-[13px] text-soft">{hoursText(shift)}</p>
          </div>
          <div className="flex justify-between gap-1 sm:justify-start sm:gap-1.5">
            {WEEKDAYS.map((day) => (
              <button
                key={day.value}
                type="button"
                aria-label={day.label}
                aria-pressed={value.shifts[day.value] === shift.id}
                onClick={() => toggle(day.value, shift.id)}
                className={DAY}
              >
                {day.short}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
