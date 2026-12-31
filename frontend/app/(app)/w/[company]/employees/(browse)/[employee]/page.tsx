import type { Metadata } from "next";

export const metadata: Metadata = { title: "Hồ sơ nhân viên" };
// The login gate renders nothing until the browser knows the user, so there is no instant shell to validate
export const instant = false;

/** Drawn by the layout, next to the list. */
export default function EmployeePage() {
  return null;
}
