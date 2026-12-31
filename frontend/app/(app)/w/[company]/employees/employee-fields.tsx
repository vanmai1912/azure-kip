"use client";

import type { ReactNode } from "react";

import { useAuth } from "@/components/auth-provider";
import { SelectField, TextButton, TextField } from "@/components/ui";
import type { Employee, JobTitle } from "@/lib/api";
import { GENDERS } from "@/lib/employees";
import type { FieldMessages } from "@/lib/field-messages";

/** Heading on the left, fields on the right; one column where there is less room. */
export function FormSection({ title, text, children }: { title: string; text?: string; children: ReactNode }) {
  return (
    <section className="@container">
      <div className="grid gap-x-10 gap-y-4 @5xl:grid-cols-[250px_minmax(0,1fr)]">
        <div className="grid content-start gap-1">
          <h2 className="text-[17px] font-bold">{title}</h2>
          {text && <p className="text-[13px] text-pretty text-soft">{text}</p>}
        </div>
        {children}
      </div>
    </section>
  );
}

const GRID = "grid grid-cols-[repeat(auto-fill,minmax(min(100%,240px),1fr))] content-start gap-x-5 gap-y-4";

type Props = {
  companyId: number;
  branchId: number;
  jobTitles: JobTitle[];
  jobTitleId: number | null;
  onJobTitleChange: (id: number | null) => void;
  onAddJobTitle: () => void;
  errors: FieldMessages;
  startedOn: string;
  /** Missing while adding someone new, who also needs an email to sign in with. */
  employee?: Employee;
  /** The working hours, between the job and the personal details. */
  children?: ReactNode;
};

export function EmployeeFields(props: Props) {
  const { companyId, branchId, jobTitles, jobTitleId, onJobTitleChange, onAddJobTitle, errors, employee } = props;
  const { state } = useAuth();
  const branches: [string, string][] =
    state.status === "signed-in"
      ? state.me.workplaces
          .filter((item) => item.role === "owner" && item.company_id === companyId)
          .map((item) => [String(item.branch_id), item.branch_name])
      : [];

  return (
    <>
      <FormSection title="Liên hệ">
        <div className={GRID}>
          <TextField
            label="Họ và tên"
            name="full_name"
            autoComplete="off"
            defaultValue={employee?.full_name}
            error={errors.full_name}
          />
          {!employee && (
            <TextField
              label="Email"
              name="email"
              type="email"
              autoComplete="off"
              hint="Người này dùng email để đăng nhập."
              error={errors.email}
            />
          )}
          <TextField
            label="Điện thoại (không bắt buộc)"
            name="phone"
            type="tel"
            autoComplete="off"
            defaultValue={employee?.phone ?? ""}
            error={errors.phone}
          />
        </div>
      </FormSection>

      <FormSection title="Công việc">
        <div className={GRID}>
          <div className="grid content-start justify-items-start gap-1.5 *:first:w-full">
            <SelectField
              label="Chức danh"
              name="job_title_id"
              emptyLabel="Chưa chọn"
              options={jobTitles.map(({ id, name }) => [String(id), name])}
              value={jobTitleId ?? ""}
              onChange={(event) => onJobTitleChange(Number(event.target.value) || null)}
              error={errors.job_title_id}
            />
            <TextButton onClick={onAddJobTitle}>Thêm chức danh</TextButton>
          </div>
          {branches.length > 1 ? (
            <SelectField
              label="Chi nhánh"
              name="branch_id"
              options={branches}
              defaultValue={employee?.branch_id ?? branchId}
              error={errors.branch_id}
            />
          ) : (
            <input type="hidden" name="branch_id" value={employee?.branch_id ?? branchId} />
          )}
          <TextField
            label="Ngày bắt đầu làm"
            name="started_on"
            type="date"
            defaultValue={props.startedOn}
            error={errors.started_on}
          />
          <TextField
            label="Thử việc đến ngày (không bắt buộc)"
            name="probation_ends_on"
            type="date"
            defaultValue={employee?.probation_ends_on ?? ""}
            error={errors.probation_ends_on}
          />
        </div>
      </FormSection>

      {props.children}

      <FormSection title="Hồ sơ" text="Không bắt buộc. Bạn có thể bổ sung sau.">
        <div className={GRID}>
          <TextField
            label="Ngày sinh"
            name="date_of_birth"
            type="date"
            defaultValue={employee?.date_of_birth ?? ""}
            error={errors.date_of_birth}
          />
          <SelectField
            label="Giới tính"
            name="gender"
            emptyLabel="Chưa chọn"
            options={GENDERS}
            defaultValue={employee?.gender ?? ""}
            error={errors.gender}
          />
          <TextField
            label="Số căn cước"
            name="id_number"
            inputMode="numeric"
            autoComplete="off"
            defaultValue={employee?.id_number ?? ""}
            error={errors.id_number}
          />
          <TextField
            label="Địa chỉ"
            name="address"
            autoComplete="off"
            defaultValue={employee?.address ?? ""}
            error={errors.address}
          />
          <TextField
            label="Hợp đồng đến ngày"
            name="contract_ends_on"
            type="date"
            defaultValue={employee?.contract_ends_on ?? ""}
            error={errors.contract_ends_on}
          />
          <TextField
            label="Lương (đồng)"
            name="salary"
            inputMode="numeric"
            autoComplete="off"
            defaultValue={employee?.salary ? Number(employee.salary).toLocaleString("vi-VN") : ""}
            error={errors.salary}
          />
        </div>
      </FormSection>
    </>
  );
}
