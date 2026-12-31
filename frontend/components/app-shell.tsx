"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, type ReactNode } from "react";

import { useAuth } from "@/components/auth-provider";
import { useWorkplace } from "@/components/current-workplace";
import { Icon, type IconName } from "@/components/icons";
import { LogoutButton } from "@/components/logout-button";
import { Menu } from "@/components/menu";
import { Avatar, Brand, PageSkeleton } from "@/components/ui";
import type { Workplace } from "@/lib/api";
import { employeesPath, ROLE_LABELS, workplacePath } from "@/lib/workplace";

/**
 * Laptop: menu on the left, page on the right, using the full width of the screen.
 * Smaller screens: the menu becomes a bar above the page.
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <Frame
      side={
        <Suspense fallback={<Brand href="/choose" />}>
          <Side />
        </Suspense>
      }
    >
      {children}
    </Frame>
  );
}

/** Shown while the login check runs, so the page does not move when it ends. */
export function AppShellSkeleton() {
  return (
    <Frame side={<Brand href="/choose" />}>
      <PageSkeleton />
    </Frame>
  );
}

function Frame({ side, children }: { side: ReactNode; children: ReactNode }) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2.5 px-4 pt-3.5 sm:px-6 lg:sticky lg:top-0 lg:h-dvh lg:flex-col lg:flex-nowrap lg:items-stretch lg:gap-4 lg:px-3.5 lg:py-6">
        {side}
      </header>
      <main className="mx-auto grid w-full max-w-[1960px] grid-cols-1 content-start gap-[18px] px-4 pt-5 pb-16 sm:px-6 lg:pt-7 lg:pr-8 lg:pl-3">
        {children}
      </main>
    </div>
  );
}

/** The workplace of the open page: someone can be the owner of one company and work in another. */
function useOpenWorkplace(): Workplace | null {
  const isEmployeePage = usePathname().includes("/my/");
  const owned = useWorkplace("owner");
  const worked = useWorkplace("employee");
  return isEmployeePage ? worked : owned;
}

type NavLink = { label: string; icon: IconName; href: string };

function linksOf(workplace: Workplace): NavLink[] {
  const today: NavLink = { label: "Hôm nay", icon: "clock", href: workplacePath(workplace) };
  if (workplace.role === "employee") return [today];
  return [today, { label: "Nhân viên", icon: "people", href: employeesPath(workplace) }];
}

function Side() {
  const pathname = usePathname();
  const workplace = useOpenWorkplace();
  const links = workplace ? linksOf(workplace) : [];

  return (
    <>
      <div className="lg:px-2.5">
        <Brand href={links[0]?.href ?? "/choose"} />
      </div>
      {workplace && <WorkplaceSwitch workplace={workplace} />}
      {links.length > 0 && (
        <nav
          aria-label="Trang"
          className={`order-last -mx-1 w-full gap-1 overflow-x-auto p-1 lg:order-none lg:mx-0 lg:grid lg:p-0 ${links.length > 1 ? "flex" : "hidden"}`}
        >
          {links.map(({ label, icon, href }) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname.startsWith(href.split("?")[0]) ? "page" : undefined}
              className="flex items-center gap-2.5 rounded-[10px] px-3 py-2.5 font-medium whitespace-nowrap text-[#4a4a50] hover:bg-fill-2 aria-[current=page]:bg-white aria-[current=page]:text-ink aria-[current=page]:shadow-control [&[aria-current=page]_svg]:text-green"
            >
              <Icon name={icon} />
              {label}
            </Link>
          ))}
        </nav>
      )}
      <Account workplace={workplace} />
    </>
  );
}

function WorkplaceText({ workplace }: { workplace: Workplace }) {
  return (
    <span className="min-w-0 flex-1 leading-[1.3]">
      <span className="block truncate font-semibold">{workplace.company_name}</span>
      <span className="block truncate text-[13px] text-soft">{workplace.branch_name}</span>
    </span>
  );
}

function WorkplaceSwitch({ workplace }: { workplace: Workplace }) {
  const { state } = useAuth();
  const all = state.status === "signed-in" ? state.me.workplaces : [];
  const box = "flex items-center gap-2 rounded-[12px] bg-fill-2 px-3 py-2";
  if (all.length < 2) {
    return (
      <div className={`${box} min-w-0 flex-1 lg:flex-none`}>
        <WorkplaceText workplace={workplace} />
      </div>
    );
  }

  return (
    <Menu
      label={`Đổi nơi làm việc, đang ở ${workplace.company_name}, ${workplace.branch_name}`}
      className="min-w-0 flex-1 lg:flex-none"
      triggerClass={`${box} hover:bg-[#dcdde2]`}
      panelClass="top-full left-0 mt-2 w-[min(280px,calc(100vw-32px))] max-h-[60vh] overflow-y-auto"
      trigger={
        <>
          <WorkplaceText workplace={workplace} />
          <Icon name="upDown" />
        </>
      }
    >
      {all.map((item) => {
        const isOpen = item.role === workplace.role && item.branch_id === workplace.branch_id;
        return (
          <Link
            key={`${item.role}-${item.branch_id}`}
            href={workplacePath(item)}
            aria-current={isOpen ? "true" : undefined}
            className="flex items-center gap-2 rounded-[10px] px-3 py-2 hover:bg-fill"
          >
            <span className="min-w-0 flex-1 leading-[1.3]">
              <span className="block truncate font-medium">
                {item.company_name}, {item.branch_name}
              </span>
              <span className="block text-[13px] text-soft">{ROLE_LABELS[item.role]}</span>
            </span>
            {isOpen && <Icon name="check" className="size-5 text-green" />}
          </Link>
        );
      })}
    </Menu>
  );
}

function Account({ workplace }: { workplace: Workplace | null }) {
  const { state } = useAuth();
  if (state.status !== "signed-in") return null;
  const { display_name: name, email } = state.me;
  return (
    <Menu
      label="Tài khoản"
      className="ml-auto lg:mt-auto lg:ml-0"
      triggerClass="flex items-center gap-2.5 rounded-full lg:rounded-[12px] lg:p-2 lg:hover:bg-fill-2"
      panelClass="top-full right-0 mt-2 w-[230px] lg:top-auto lg:bottom-full lg:left-0 lg:mt-0 lg:mb-2"
      trigger={
        <>
          <Avatar name={name} />
          <span className="hidden min-w-0 leading-[1.3] lg:block">
            <span className="block truncate font-semibold">{name}</span>
            {workplace && <span className="block text-[13px] text-soft">{ROLE_LABELS[workplace.role]}</span>}
          </span>
        </>
      }
    >
      <p className="px-3 py-2 leading-[1.3]">
        <span className="block font-semibold lg:hidden">{name}</span>
        <span className="block text-[13px] break-all text-soft">{email}</span>
      </p>
      <LogoutButton className="rounded-[10px] px-3 py-2 hover:bg-fill" />
    </Menu>
  );
}
