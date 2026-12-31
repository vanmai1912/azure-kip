"use client";

import { useParams, useSearchParams } from "next/navigation";

import { useAuth } from "@/components/auth-provider";
import { ButtonLink, PageTitle } from "@/components/ui";
import type { Workplace } from "@/lib/api";

/** The workplace in the address, if this person has it with this role. */
export function useWorkplace(role: Workplace["role"]): Workplace | null {
  const { state } = useAuth();
  const { company } = useParams<{ company: string }>();
  const branch = useSearchParams().get("branch");
  if (state.status !== "signed-in") return null;

  const found = state.me.workplaces.find(
    (item) =>
      item.role === role &&
      String(item.company_id) === company &&
      (role === "employee" || String(item.branch_id) === branch),
  );
  return found ?? null;
}

export function WorkplaceNotFound() {
  return (
    <div className="card grid justify-items-start gap-5 p-8">
      <PageTitle>Không tìm thấy nơi làm việc này</PageTitle>
      <ButtonLink href="/choose" primary>
        Chọn nơi làm việc
      </ButtonLink>
    </div>
  );
}
