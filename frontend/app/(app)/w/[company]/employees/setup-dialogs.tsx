"use client";

import { useState, type FormEvent, type ReactNode } from "react";

import { Dialog } from "@/components/dialog";
import { Button, TextField } from "@/components/ui";
import { useSubmit } from "@/hooks/use-submit";
import {
  addJobTitle,
  addShift,
  addWorkSchedule,
  type JobTitle,
  type Shift,
  type WorkSchedule,
} from "@/lib/api";
import { WEEKDAYS } from "@/lib/employees";

type DialogProps<T> = { companyId: number; onClose: () => void; onAdded: (item: T) => void };

const readText = (data: FormData, name: string) => String(data.get(name) ?? "").trim();

type FormProps = {
  message: string;
  isSending: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
  children: ReactNode;
};

function DialogForm({ message, isSending, onSubmit, onClose, children }: FormProps) {
  return (
    <form className="grid gap-4" onSubmit={onSubmit} noValidate>
      {children}
      <p role="alert" className="text-red empty:hidden">
        {message}
      </p>
      <div className="flex justify-end gap-3 pt-2">
        <Button type="button" onClick={onClose}>
          Huỷ
        </Button>
        <Button primary disabled={isSending}>
          {isSending ? "Đang thêm…" : "Thêm"}
        </Button>
      </div>
    </form>
  );
}

export function JobTitleDialog({ companyId, onClose, onAdded }: DialogProps<JobTitle>) {
  const { errors, message, isSending, submit } = useSubmit();

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    submit(event.currentTarget, async () => onAdded(await addJobTitle(companyId, readText(data, "name"))));
  }

  return (
    <Dialog title="Thêm chức danh" onClose={onClose}>
      <DialogForm message={message} isSending={isSending} onSubmit={save} onClose={onClose}>
        <TextField label="Tên chức danh" name="name" autoComplete="off" hint="Ví dụ: Phục vụ, Thu ngân." error={errors.name} />
      </DialogForm>
    </Dialog>
  );
}

export function ScheduleDialog({ companyId, onClose, onAdded }: DialogProps<WorkSchedule>) {
  const { errors, message, isSending, submit } = useSubmit();
  const [weekdays, setWeekdays] = useState([1, 2, 3, 4, 5]);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const hours = {
      start_time: readText(data, "start_time"),
      end_time: readText(data, "end_time"),
      break_start: readText(data, "break_start") || null,
      break_end: readText(data, "break_end") || null,
    };
    const days = weekdays.map((weekday) => ({ weekday, ...hours }));
    submit(event.currentTarget, async () =>
      onAdded(await addWorkSchedule(companyId, { name: readText(data, "name"), days })),
    );
  }

  return (
    <Dialog title="Thêm lịch cố định" onClose={onClose}>
      <DialogForm message={message} isSending={isSending} onSubmit={save} onClose={onClose}>
        <TextField label="Tên lịch" name="name" autoComplete="off" hint="Ví dụ: Giờ hành chính." error={errors.name} />
        <div role="group" aria-label="Ngày làm trong tuần" className="grid gap-1.5">
          <p className="text-[13px] text-soft">Ngày làm trong tuần</p>
          <div className="flex justify-between gap-1 sm:justify-start sm:gap-1.5">
            {WEEKDAYS.map((day) => (
              <button
                key={day.value}
                type="button"
                aria-label={day.label}
                aria-pressed={weekdays.includes(day.value)}
                onClick={() =>
                  setWeekdays((chosen) =>
                    chosen.includes(day.value) ? chosen.filter((item) => item !== day.value) : [...chosen, day.value],
                  )
                }
                className="size-9 cursor-pointer rounded-full bg-fill text-[13px] hover:bg-fill-2 aria-pressed:bg-ink aria-pressed:font-semibold aria-pressed:text-white sm:size-10"
              >
                {day.short}
              </button>
            ))}
          </div>
          {errors.days && <p className="text-[13px] text-red">{errors.days}</p>}
        </div>
        <div className="grid grid-cols-2 gap-4">
          <TextField label="Bắt đầu" name="start_time" type="time" defaultValue="08:00" error={errors.start_time} />
          <TextField label="Kết thúc" name="end_time" type="time" defaultValue="17:00" error={errors.end_time} />
          <TextField label="Nghỉ từ" name="break_start" type="time" defaultValue="12:00" error={errors.break_start} />
          <TextField label="Nghỉ đến" name="break_end" type="time" defaultValue="13:00" error={errors.break_end} />
        </div>
        <p className="text-[13px] text-soft">Không nghỉ giữa giờ thì xoá trống hai ô nghỉ.</p>
      </DialogForm>
    </Dialog>
  );
}

export function ShiftDialog({ companyId, onClose, onAdded }: DialogProps<Shift>) {
  const { errors, message, isSending, submit } = useSubmit();

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    submit(event.currentTarget, async () =>
      onAdded(
        await addShift(companyId, {
          name: readText(data, "name"),
          start_time: readText(data, "start_time"),
          end_time: readText(data, "end_time"),
          break_minutes: Number(readText(data, "break_minutes")),
        }),
      ),
    );
  }

  return (
    <Dialog title="Thêm ca" onClose={onClose}>
      <DialogForm message={message} isSending={isSending} onSubmit={save} onClose={onClose}>
        <TextField label="Tên ca" name="name" autoComplete="off" hint="Ví dụ: Ca sáng." error={errors.name} />
        <div className="grid grid-cols-2 gap-4">
          <TextField label="Bắt đầu" name="start_time" type="time" error={errors.start_time} />
          <TextField label="Kết thúc" name="end_time" type="time" error={errors.end_time} />
        </div>
        <TextField
          label="Nghỉ giữa ca (phút)"
          name="break_minutes"
          type="number"
          min={0}
          defaultValue={0}
          error={errors.break_minutes}
        />
        <p className="text-[13px] text-soft">Ca đêm kết thúc vào sáng hôm sau, ví dụ 22:00 đến 06:00.</p>
      </DialogForm>
    </Dialog>
  );
}
