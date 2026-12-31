"use client";

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";

import { useAuth } from "@/components/auth-provider";
import { Dialog } from "@/components/dialog";
import { Icon, type IconName } from "@/components/icons";
import { Avatar, Button, ErrorNotice, PageSkeleton, TextField } from "@/components/ui";
import { useLoad } from "@/hooks/use-load";
import { useSubmit } from "@/hooks/use-submit";
import {
  changeAssignment,
  changeEmployee,
  getEmployee,
  resetTemporaryPassword,
  type Assignment,
  type Employee,
  type Workplace,
} from "@/lib/api";
import {
  clockTime,
  employmentLabel,
  formatDay,
  formatMoney,
  GENDERS,
  readEmployee,
  toAssignmentInput,
  toHoursChoice,
  WEEKDAYS,
} from "@/lib/employees";

import { EmployeeFields } from "../employee-fields";
import { HoursPicker } from "../hours-picker";
import { TemporaryPassword } from "../temporary-password";
import { useCompanyOptions } from "../use-company-options";

type Props = {
  id: string;
  workplace: Workplace;
  /** The list next to the profile shows some of the same details. */
  onChanged: () => void;
};

export function EmployeeProfile({ id, workplace, onChanged }: Props) {
  const { company_id: companyId } = workplace;
  const load = useCallback(() => getEmployee(companyId, id), [companyId, id]);
  const { data: employee, error, reload, setData } = useLoad(load);
  const [editing, setEditing] = useState<"details" | "hours" | null>(null);

  if (!employee) return error ? <ErrorNotice error={error} onRetry={reload} /> : <PageSkeleton />;

  const close = () => setEditing(null);
  function finish(changed: Employee) {
    setData(changed);
    close();
    onChanged();
  }

  const subtitle = [employee.job_title, employmentLabel(employee.employment_type).toLowerCase(), employee.is_on_probation && "thử việc"];
  return (
    <>
      {error && <ErrorNotice error={error} onRetry={reload} />}
      <article className="@container card grid grid-cols-1 gap-7 p-5 sm:p-7">
        <header className="grid justify-items-center gap-1 text-center">
          <Avatar name={employee.full_name} size="large" />
          <h2 className="mt-2.5 text-[24px] leading-[1.2] font-bold tracking-[-0.022em] text-balance">
            {employee.full_name}
          </h2>
          <p className="text-soft">{subtitle.filter(Boolean).join(", ")}</p>
        </header>
        <div className="grid grid-flow-col auto-cols-fr gap-2">
          {employee.phone && (
            <a href={`tel:${employee.phone.replace(/[^+\d]/g, "")}`} className={ACTION}>
              <Icon name="phone" />
              Gọi
            </a>
          )}
          <Action icon="calendar" label="Đổi giờ làm" onClick={() => setEditing("hours")} />
          <Action icon="edit" label="Sửa" onClick={() => setEditing("details")} />
        </div>
        <Hours employee={employee} />
        <Details employee={employee} />
        <Account employee={employee} companyId={companyId} />
      </article>
      {editing === "hours" && (
        <HoursDialog employee={employee} companyId={companyId} onSaved={finish} onCancel={close} />
      )}
      {editing === "details" && (
        <DetailsDialog employee={employee} companyId={companyId} onSaved={finish} onCancel={close} />
      )}
    </>
  );
}

const ACTION =
  "grid cursor-pointer justify-items-center gap-1.5 rounded-[12px] bg-fill px-1 py-3 text-[13px] font-semibold text-green hover:bg-fill-2";

function Action({ icon, label, onClick }: { icon: IconName; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={ACTION}>
      <Icon name={icon} />
      {label}
    </button>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid grid-cols-1 gap-3">
      <h3 className="text-[16px] font-bold">{title}</h3>
      {children}
    </section>
  );
}

function Hours({ employee }: { employee: Employee }) {
  const { assignments, today } = employee;
  return (
    <Section title="Giờ làm trong tuần">
      {assignments.length === 0 && (
        <p className="text-soft">Chưa xếp giờ làm, nên Kíp chưa tính được đi muộn, về sớm hay vắng.</p>
      )}
      {assignments.map((assignment) => (
        <div key={assignment.effective_from} className="grid gap-2 not-last:mb-2">
          <p className="text-[13px] text-soft">{describe(assignment, today)}</p>
          <Week assignment={assignment} />
        </div>
      ))}
    </Section>
  );
}

/** For example "Ca sáng, Ca tối, từ 04/01/2027". */
function describe({ effective_from: from, effective_to: to, days }: Assignment, today: string): string {
  const names = [...new Set(days.map((day) => day.name))];
  return [...names, from > today && `từ ${formatDay(from)}`, to && `đến hết ${formatDay(to)}`].filter(Boolean).join(", ");
}

function Week({ assignment }: { assignment: Assignment }) {
  return (
    <ul className="grid grid-cols-7 gap-1.5 text-center">
      {WEEKDAYS.map((weekday) => {
        const day = assignment.days.find((item) => item.weekday === weekday.value);
        return (
          <li key={weekday.value} className="grid gap-1.5">
            <abbr title={weekday.label} className="text-[12px] text-soft no-underline">
              {weekday.short}
            </abbr>
            <span
              className={`grid h-[54px] content-center rounded-[9px] text-[12px] leading-[1.35] ${
                day ? "bg-[#e0f5e5] font-semibold text-green" : "bg-fill text-soft"
              }`}
            >
              {day ? (
                <>
                  <span>{clockTime(day.start_time)}</span>
                  <span>{clockTime(day.end_time)}</span>
                </>
              ) : (
                "Nghỉ"
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

type EditProps = { employee: Employee; companyId: number; onSaved: (employee: Employee) => void; onCancel: () => void };

function HoursDialog({ employee, companyId, onSaved, onCancel }: EditProps) {
  const { errors, message, isSending, submit } = useSubmit();
  const [hours, setHours] = useState(() => toHoursChoice(employee, employee.assignments[0]));
  const { options, error, reload, dialogs, openDialog } = useCompanyOptions(companyId, {
    onSchedule: (scheduleId) => setHours((current) => ({ ...current, scheduleId })),
  });

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const effectiveFrom = String(new FormData(event.currentTarget).get("effective_from"));
    submit(event.currentTarget, async () =>
      onSaved(
        await changeAssignment(companyId, employee.id, { ...toAssignmentInput(hours), effective_from: effectiveFrom }),
      ),
    );
  }

  return (
    <>
      <Dialog title="Đổi giờ làm" size="medium" onClose={onCancel}>
        {error && <ErrorNotice error={error} onRetry={reload} />}
        {!options && !error && <p className="text-soft">Đang tải…</p>}
        {options && (
          <form className="grid gap-6" onSubmit={save} noValidate>
            <HoursPicker
              value={hours}
              onChange={setHours}
              schedules={options.schedules}
              shifts={options.shifts}
              onAddSchedule={() => openDialog("schedule")}
              onAddShift={() => openDialog("shift")}
              errors={errors}
            />
            <TextField
              label="Áp dụng từ ngày"
              name="effective_from"
              type="date"
              min={employee.today}
              defaultValue={employee.today}
              hint="Thay cho mọi giờ làm đã xếp từ ngày này trở đi."
              error={errors.effective_from}
            />
            <FormActions message={message} isSending={isSending} onCancel={onCancel} />
          </form>
        )}
      </Dialog>
      {dialogs}
    </>
  );
}

function DetailsDialog({ employee, companyId, onSaved, onCancel }: EditProps) {
  const { errors, message, isSending, submit } = useSubmit();
  const [jobTitleId, setJobTitleId] = useState(employee.job_title_id);
  const { options, error, reload, dialogs, openDialog } = useCompanyOptions(companyId, { onJobTitle: setJobTitleId });

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    submit(event.currentTarget, async () =>
      onSaved(await changeEmployee(companyId, employee.id, readEmployee(data))),
    );
  }

  return (
    <>
      <Dialog title="Sửa thông tin" size="wide" onClose={onCancel}>
        {error && <ErrorNotice error={error} onRetry={reload} />}
        {!options && !error && <p className="text-soft">Đang tải…</p>}
        {options && (
          <form className="grid gap-7" onSubmit={save} noValidate>
            <EmployeeFields
              companyId={companyId}
              branchId={employee.branch_id}
              jobTitles={options.jobTitles}
              jobTitleId={jobTitleId}
              onJobTitleChange={setJobTitleId}
              onAddJobTitle={() => openDialog("job-title")}
              startedOn={employee.started_on}
              employee={employee}
              errors={errors}
            />
            <FormActions message={message} isSending={isSending} onCancel={onCancel} />
          </form>
        )}
      </Dialog>
      {dialogs}
    </>
  );
}

function FormActions({ message, isSending, onCancel }: { message: string; isSending: boolean; onCancel: () => void }) {
  return (
    <div className="grid gap-4">
      <p role="alert" className="text-red empty:hidden">
        {message}
      </p>
      <div className="flex justify-end gap-3">
        <Button type="button" onClick={onCancel}>
          Huỷ
        </Button>
        <Button primary disabled={isSending}>
          {isSending ? "Đang lưu…" : "Lưu"}
        </Button>
      </div>
    </div>
  );
}

/** Most people have none, so its absence is not worth a word. */
const PROBATION = "Ngày hết thử việc";

function Details({ employee }: { employee: Employee }) {
  const { state } = useAuth();
  const branch =
    state.status === "signed-in" &&
    state.me.workplaces.find((item) => item.role === "owner" && item.branch_id === employee.branch_id);
  const day = (date: string | null) => date && formatDay(date);
  const items: [label: string, value: string | null | undefined | false][] = [
    ["Điện thoại", employee.phone],
    ["Chi nhánh", branch && branch.branch_name],
    ["Bắt đầu làm", day(employee.started_on)],
    [PROBATION, day(employee.probation_ends_on)],
    ["Ngày hết hợp đồng", day(employee.contract_ends_on)],
    ["Lương", employee.salary && formatMoney(employee.salary)],
    ["Ngày sinh", day(employee.date_of_birth)],
    ["Giới tính", GENDERS.find(([value]) => value === employee.gender)?.[1]],
    ["Số căn cước", employee.id_number],
    ["Địa chỉ", employee.address],
  ];
  const missing = items.filter(([label, value]) => !value && label !== PROBATION).map(([label]) => label.toLowerCase());
  return (
    <Section title="Thông tin">
      <dl className="grid gap-x-10 gap-y-2.5 @2xl:grid-cols-2">
        {items.map(
          ([label, value]) =>
            value && (
              <div key={label} className="flex justify-between gap-5">
                <dt className="shrink-0 text-soft">{label}</dt>
                <dd className="min-w-0 text-right font-medium break-words">{value}</dd>
              </div>
            ),
        )}
      </dl>
      {missing.length > 0 && <p className="text-[13px] text-pretty text-soft">Chưa có {missing.join(", ")}.</p>}
    </Section>
  );
}

function Account({ employee, companyId }: { employee: Employee; companyId: number }) {
  const { message, isSending, submit } = useSubmit();
  const [password, setPassword] = useState<string | null>(null);

  // Next.js keeps a page it leaves; the password must not still be there on the way back
  useEffect(() => () => setPassword(null), []);

  function reset() {
    submit(null, async () => setPassword((await resetTemporaryPassword(companyId, employee.id)).temporary_password));
  }

  return (
    <Section title="Tài khoản">
      {password ? (
        <TemporaryPassword email={employee.email} password={password} />
      ) : (
        <div className="grid justify-items-start gap-4">
          <div className="max-w-full">
            <p className="break-all">{employee.email}</p>
            {employee.can_reset_password && (
              <p className="mt-1 text-[13px] text-soft">Chưa đăng nhập lần đầu. Mất mật khẩu tạm thì tạo cái mới, cái cũ sẽ hết dùng được.</p>
            )}
          </div>
          {employee.can_reset_password && (
            <Button type="button" onClick={reset} disabled={isSending}>
              Tạo mật khẩu tạm mới
            </Button>
          )}
          <p role="alert" className="text-red empty:hidden">
            {message}
          </p>
        </div>
      )}
    </Section>
  );
}
