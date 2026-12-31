import type { Metadata } from "next";

export const metadata: Metadata = { title: "Nhân viên" };
// The login gate renders nothing until the browser knows the user, so there is no instant shell to validate
export const instant = false;

/** The layout shows the list and the open profile, so the list stays while moving between people. */
export default function EmployeesPage() {
  return null;
}
