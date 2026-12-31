"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useState } from "react";

import { useWorkplace, WorkplaceNotFound } from "@/components/current-workplace";
import { Icon } from "@/components/icons";
import {
  ButtonLink,
  EmptyState,
  ErrorNotice,
  PageSkeleton,
  PageTitle,
  Person,
  Segmented,
  Tag,
  TEXT_LINK,
  WithIcon,
} from "@/components/ui";
import { useLoad } from "@/hooks/use-load";
import { getEmployees, type EmployeeRow, type Workplace } from "@/lib/api";
import { employmentLabel, searchable } from "@/lib/employees";
import { employeesPath } from "@/lib/workplace";

import { EmployeeProfile } from "./employee-profile";

export function EmployeeList() {
  const workplace = useWorkplace("owner");
  if (!workplace) return <WorkplaceNotFound />;
  return <BranchEmployees key={workplace.branch_id} workplace={workplace} />;
}

function BranchEmployees({ workplace }: { workplace: Workplace }) {
  const { company_id: companyId, branch_id: branchId } = workplace;
  const load = useCallback(() => getEmployees(companyId, branchId), [companyId, branchId]);
  const { data, error, reload } = useLoad(load);

  return (
    <>
      {error && <ErrorNotice error={error} onRetry={reload} />}
      {!data && !error && <PageSkeleton />}
      {data && <People people={data.items} workplace={workplace} onChanged={reload} />}
    </>
  );
}

type Filter = "all" | "official" | "probation";

type PeopleProps = { people: EmployeeRow[]; workplace: Workplace; onChanged: () => void };

/**
 * Laptop: list and profile side by side, starting with the first person.
 * Smaller screens: the list, or one profile, depending on the address.
 */
function People({ people, workplace, onChanged }: PeopleProps) {
  const { employee: openId } = useParams<{ employee?: string }>();
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");

  const onProbation = people.filter((person) => person.is_on_probation).length;
  const words = searchable(search).split(/\s+/).filter(Boolean);
  const shown = people.filter((person) => {
    if (filter !== "all" && person.is_on_probation !== (filter === "probation")) return false;
    const text = searchable([person.full_name, person.job_title, person.phone].filter(Boolean).join(" "));
    return words.every((word) => text.includes(word));
  });
  const profileId = openId ?? (people.length > 0 ? String(people[0].id) : null);
  const addButton = (
    <ButtonLink primary href={employeesPath(workplace, "/new")}>
      <WithIcon icon="plus">
        <span>
          Thêm<span className="max-sm:sr-only"> nhân viên</span>
        </span>
      </WithIcon>
    </ButtonLink>
  );

  return (
    <>
      <header className={`flex-wrap items-center justify-between gap-x-6 gap-y-3 xl:flex ${openId ? "hidden" : "flex"}`}>
        <PageTitle>
          Nhân viên {people.length > 0 && <span className="font-medium text-[#8a8a92]">{people.length}</span>}
        </PageTitle>
        {people.length > 0 && addButton}
      </header>
      {openId && (
        <Link href={employeesPath(workplace)} className={`flex items-center gap-1 font-medium xl:hidden ${TEXT_LINK}`}>
          <WithIcon icon="left">Nhân viên</WithIcon>
        </Link>
      )}

      {people.length === 0 && !openId && (
        <EmptyState
          title="Thêm người đầu tiên của chi nhánh"
          text="Mỗi người có một tài khoản riêng. Kíp tạo mật khẩu tạm, bạn gửi cho họ để đăng nhập và bấm vào ca."
        >
          {addButton}
        </EmptyState>
      )}
      <div
        className={`grid grid-cols-1 items-start gap-[18px] ${people.length > 0 ? "xl:grid-cols-[minmax(0,1fr)_clamp(390px,32vw,560px)]" : ""}`}
      >
        {people.length > 0 && (
          <section className={`gap-[18px] xl:grid ${openId ? "hidden" : "grid"}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Segmented
                label="Lọc nhân viên"
                value={filter}
                onChange={setFilter}
                choices={[
                  { value: "all", label: "Tất cả" },
                  { value: "official", label: "Chính thức", count: people.length - onProbation },
                  { value: "probation", label: "Thử việc", count: onProbation },
                ]}
              />
              <label className="flex w-full items-center gap-2.5 rounded-[11px] bg-white px-3.5 text-soft shadow-control focus-within:outline-3 focus-within:outline-green/45 sm:w-[330px]">
                <Icon name="search" />
                <input
                  type="search"
                  aria-label="Tìm nhân viên"
                  placeholder="Tìm tên, chức danh, điện thoại"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  className="w-full py-2.5 text-base text-ink outline-none placeholder:text-soft"
                />
              </label>
            </div>
            {shown.length === 0 ? (
              <p className="card py-14 text-center text-soft">Không tìm thấy ai.</p>
            ) : (
              <ul className="@container card overflow-hidden">
                {shown.map((person) => (
                  <Row
                    key={person.id}
                    person={person}
                    isOpen={String(person.id) === profileId}
                    href={employeesPath(workplace, `/${person.id}`)}
                  />
                ))}
              </ul>
            )}
          </section>
        )}
        {profileId && (
          <div className={`xl:sticky xl:top-7 ${openId ? "" : "hidden xl:block"}`}>
            <EmployeeProfile key={profileId} id={profileId} workplace={workplace} onChanged={onChanged} />
          </div>
        )}
      </div>
    </>
  );
}

function Row({ person, isOpen, href }: { person: EmployeeRow; isOpen: boolean; href: string }) {
  const hours = person.plan_names.join(", ");
  return (
    <li className="border-line not-first:border-t">
      <Link
        href={href}
        scroll={false}
        aria-current={isOpen ? "true" : undefined}
        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-5 py-3 hover:bg-[#fafafb] xl:aria-[current=true]:bg-[#eef8f0] @xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_104px]"
      >
        <Person name={person.full_name} note={person.job_title ?? "Chưa có chức danh"} />
        <span className="hidden min-w-0 leading-[1.35] @xl:block">
          <span className={`block truncate ${hours ? "" : "text-soft"}`}>{hours || "Chưa có giờ làm"}</span>
          <span className="block text-[13px] text-soft">{employmentLabel(person.employment_type)}</span>
        </span>
        <span className="text-right">
          {!hours ? <Tag tone="red">Chưa xếp lịch</Tag> : person.is_on_probation && <Tag>Thử việc</Tag>}
        </span>
      </Link>
    </li>
  );
}
