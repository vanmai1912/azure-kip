import { publicMetadata } from "@/lib/site";

import { LoginForm } from "./login-form";

export const metadata = publicMetadata({
  path: "/login",
  title: "Đăng nhập",
  description: "Đăng nhập Kíp để chấm công, xem bảng công và quản lý nhân viên.",
});

export default function LoginPage() {
  return <LoginForm />;
}
