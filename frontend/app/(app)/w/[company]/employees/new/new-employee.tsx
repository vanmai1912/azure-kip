"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

import { useWorkplace, WorkplaceNotFound } from "@/components/current-workplace";
import { Icon } from "@/components/icons";
import { Button, ButtonLink, ErrorNotice, PageSkeleton, PageTitle, TEXT_LINK, WithIcon } from "@/components/ui";
import { useSubmit } from "@/hooks/use-submit";
import { addEmployee, type NewEmployee as Added, type Workplace } from "@/lib/api";
import { dateIn } from "@/lib/attendance";
import { NO_HOURS, readEmployee, toAssignmentInput } from "@/lib/employees";
import { employeesPath } from "@/lib/workplace";

import { EmployeeFields, FormSection } from "../employee-fields";
import { HoursPicker } from "../hours-picker";
import { TemporaryPassword } from "../temporary-password";
import { useCompanyOptions } from "../use-company-options";

type Result = { name: string; added: Added };

export function NewEmployee() {
  const workplace = useWorkplace("owner");
  const [result, setResult] = useState<Result | null>(null);

  // Next.js keeps a page it leaves; the password must not still be there on the way back
  useEffect(() => () => setResult(null), []);

  if (!workplace) return <WorkplaceNotFound />;
  if (result) return <Done result={result} workplace={workplace} onAddMore={() => setResult(null)} />;
  return <NewEmployeeForm key={workplace.branch_id} workplace={workplace} onDone={setResult} />;
}

function NewEmployeeForm({ workplace, onDone }: { workplace: Workplace; onDone: (result: Result) => void }) {
  const { company_id: companyId, branch_id: branchId } = workplace;
  const { errors, message, isSending, submit } = useSubmit();
  const [jobTitleId, setJobTitleId] = useState<number | null>(null);
  const [hours, setHours] = useState(NO_HOURS);
  const [today] = useState(() => dateIn(Intl.DateTimeFormat().resolvedOptions().timeZone, Date.now()));
  const { options, error, reload, dialogs, openDialog } = useCompanyOptions(companyId, {
    onJobTitle: setJobTitleId,
    onSchedule: (scheduleId) => setHours((current) => ({ ...current, scheduleId })),
  });

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    submit(event.currentTarget, async () => {
      const employee = readEmployee(data);
      const added = await addEmployee(companyId, {
        ...employee,
        email: String(data.get("email")).trim(),
        assignment: toAssignmentInput(hours),
      });
      onDone({ name: employee.full_name, added });
      window.scrollTo(0, 0);
    });
  }

  return (
    <>
      <header className="grid gap-1.5">
        <Link href={employeesPath(workplace)} className={`flex items-center gap-1 justify-self-start font-medium ${TEXT_LINK}`}>
          <WithIcon icon="left">Nhân viên</WithIcon>
        </Link>
        <PageTitle>Thêm nhân viên</PageTitle>
      </header>
      {error && <ErrorNotice error={error} onRetry={reload} />}
      {!options && !error && <PageSkeleton />}
      {options && (
        <form className="grid grid-cols-1 gap-[18px] [&>section]:card [&>section]:p-5 sm:[&>section]:p-7" onSubmit={save} noValidate>
          <EmployeeFields
            companyId={companyId}
            branchId={branchId}
            jobTitles={options.jobTitles}
            jobTitleId={jobTitleId}
            onJobTitleChange={setJobTitleId}
            onAddJobTitle={() => openDialog("job-title")}
            startedOn={today}
            errors={errors}
          >
            <FormSection title="Giờ làm" text="Kíp dựa vào đây để biết ai đi muộn, về sớm hay vắng. Để trống cũng được, rồi xếp sau.">
              <HoursPicker
                value={hours}
                onChange={setHours}
                schedules={options.schedules}
                shifts={options.shifts}
                onAddSchedule={() => openDialog("schedule")}
                onAddShift={() => openDialog("shift")}
                errors={errors}
              />
            </FormSection>
          </EmployeeFields>
          <div className="flex flex-wrap items-center justify-end gap-x-5 gap-y-3 pt-1">
            <p role="alert" className="text-red empty:hidden">
              {message}
            </p>
            <Button primary disabled={isSending} className="px-6">
              {isSending ? "Đang thêm…" : "Thêm nhân viên"}
            </Button>
          </div>
        </form>
      )}
      {dialogs}
    </>
  );
}

function Done({ result, workplace, onAddMore }: { result: Result; workplace: Workplace; onAddMore: () => void }) {
  const { name, added } = result;
  return (
    <section className="mx-auto grid w-full max-w-[560px] gap-6 card p-6 text-center sm:mt-[5vh] sm:p-9">
      <div className="grid justify-items-center gap-2">
        <span className="grid size-14 place-items-center rounded-full bg-[#e0f5e5] text-green">
          <Icon name="check" className="size-7" />
        </span>
        <PageTitle>Đã thêm {name}</PageTitle>
        <p className="text-[16px] text-pretty text-soft">
          {added.temporary_password
            ? "Gửi thông tin đăng nhập này cho nhân viên."
            : `Email ${added.email} đã có tài khoản Kíp. Họ đăng nhập bằng mật khẩu đang dùng và sẽ thấy nơi làm việc mới này.`}
        </p>
      </div>
      {added.temporary_password && <TemporaryPassword email={added.email} password={added.temporary_password} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <ButtonLink href={employeesPath(workplace, `/${added.id}`)}>Xem hồ sơ</ButtonLink>
        <Button type="button" primary onClick={onAddMore}>
          Thêm người nữa
        </Button>
      </div>
    </section>
  );
}
