import type { Me, Workplace } from "@/lib/api";

export const ROLE_LABELS: Record<Workplace["role"], string> = { owner: "Chủ công ty", employee: "Nhân viên" };

export function workplacePath(workplace: Workplace): string {
  const base = `/w/${workplace.company_id}`;
  // An employee works in one branch, so the address does not need it
  return workplace.role === "owner" ? `${base}/today?branch=${workplace.branch_id}` : `${base}/my/today`;
}

export function employeesPath(workplace: Workplace, page = ""): string {
  return `/w/${workplace.company_id}/employees${page}?branch=${workplace.branch_id}`;
}

/** One workplace opens directly; otherwise the person chooses. */
export function landingPath(me: Me): string {
  return me.workplaces.length === 1 ? workplacePath(me.workplaces[0]) : "/choose";
}
