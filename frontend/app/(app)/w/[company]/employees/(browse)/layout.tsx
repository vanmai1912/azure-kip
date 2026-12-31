import { Suspense, type ReactNode } from "react";

import { EmployeeList } from "./employee-list";

export default function EmployeesLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Suspense>
        <EmployeeList />
      </Suspense>
      {children}
    </>
  );
}
