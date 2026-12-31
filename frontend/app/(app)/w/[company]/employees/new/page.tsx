import type { Metadata } from "next";
import { Suspense } from "react";

import { NewEmployee } from "./new-employee";

export const metadata: Metadata = { title: "Thêm nhân viên" };
// The login gate renders nothing until the browser knows the user, so there is no instant shell to validate
export const instant = false;

export default function NewEmployeePage() {
  return (
    <Suspense>
      <NewEmployee />
    </Suspense>
  );
}
