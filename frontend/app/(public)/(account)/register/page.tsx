import { publicMetadata } from "@/lib/site";

import { RegisterForm } from "./register-form";

export const metadata = publicMetadata({
  path: "/register",
  title: "Đăng ký công ty",
  description: "Đăng ký Kíp miễn phí để chấm công, xem bảng công và duyệt đơn nghỉ cho quán, cửa hàng của bạn.",
});

export default function RegisterPage() {
  return <RegisterForm />;
}
