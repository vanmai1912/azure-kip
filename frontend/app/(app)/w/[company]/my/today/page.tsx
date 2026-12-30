import type { Metadata } from "next";
import { Suspense } from "react";

import { MyToday } from "./my-today";

export const metadata: Metadata = { title: "Hôm nay" };
// The login gate renders nothing until the browser knows the user, so there is no instant shell to validate
export const instant = false;

export default function MyTodayPage() {
  return (
    <Suspense>
      <MyToday />
    </Suspense>
  );
}
