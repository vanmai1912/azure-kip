"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";

import { useAuth } from "@/components/auth-provider";
import { PageTitle } from "@/components/ui";
import type { Workplace } from "@/lib/api";

const LINK = "text-green underline-offset-3 hover:underline";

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
    <>
      <PageTitle>Không tìm thấy nơi làm việc này</PageTitle>
      <Link href="/choose" className={LINK}>
        Chọn nơi làm việc
      </Link>
    </>
  );
}

export function WorkplaceName({ workplace }: { workplace: Workplace }) {
  const { state } = useAuth();
  const canChange = state.status === "signed-in" && state.me.workplaces.length > 1;
  return (
    <p className="text-soft">
      {workplace.company_name}, {workplace.branch_name}
      {canChange && (
        <Link href="/choose" className={`${LINK} ml-3`}>
          Đổi
        </Link>
      )}
    </p>
  );
}
