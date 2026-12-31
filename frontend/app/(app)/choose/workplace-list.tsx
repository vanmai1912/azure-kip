"use client";

import Link from "next/link";

import { useAuth } from "@/components/auth-provider";
import { Avatar } from "@/components/ui";
import { ROLE_LABELS, workplacePath } from "@/lib/workplace";

export function WorkplaceList() {
  const { state } = useAuth();
  if (state.status !== "signed-in") return null;
  if (state.me.workplaces.length === 0) return <p className="card p-8 text-soft">Tài khoản này chưa thuộc công ty nào.</p>;

  return (
    <ul className="grid gap-[18px] sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
      {state.me.workplaces.map((workplace) => (
        <li key={`${workplace.role}-${workplace.branch_id}`}>
          <Link
            href={workplacePath(workplace)}
            className="card flex items-center gap-4 p-5 leading-[1.35] hover:bg-[#fafafb]"
          >
            <Avatar name={workplace.company_name} size="medium" />
            <span className="min-w-0">
              <span className="block text-[17px] font-semibold">{workplace.company_name}</span>
              <span className="block text-soft">
                {workplace.branch_name}, {ROLE_LABELS[workplace.role].toLowerCase()}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
