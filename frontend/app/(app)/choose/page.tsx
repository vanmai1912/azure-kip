import type { Metadata } from "next";

import { PageTitle } from "@/components/ui";

import { WorkplaceList } from "./workplace-list";

export const metadata: Metadata = { title: "Chọn nơi làm việc" };
// The login gate renders nothing until the browser knows the user, so there is no instant shell to validate
export const instant = false;

export default function ChoosePage() {
  return (
    <>
      <PageTitle>Bạn vào đâu?</PageTitle>
      <WorkplaceList />
    </>
  );
}
