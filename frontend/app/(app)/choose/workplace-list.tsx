"use client";

import Link from "next/link";

import { useAuth } from "@/components/auth-provider";
import { ROLE_LABELS, workplacePath } from "@/lib/workplace";

export function WorkplaceList() {
  const { state } = useAuth();
  if (state.status !== "signed-in") return null;
  if (state.me.workplaces.length === 0) return <p>Tài khoản này chưa thuộc công ty nào.</p>;

  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
      {state.me.workplaces.map((workplace) => (
        <li key={`${workplace.role}-${workplace.branch_id}`}>
          <Link
            href={workplacePath(workplace)}
            className="grid rounded-[14px] bg-fill px-[18px] py-3.5 hover:bg-fill-2"
          >
            <span className="font-semibold">
              {workplace.company_name}, {workplace.branch_name}
            </span>
            <span className="text-[13px] text-soft">{ROLE_LABELS[workplace.role]}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
