"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import { useAuth } from "@/components/auth-provider";
import { Button, PageTitle, SelectField, TEXT_LINK, TextField } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { errorMessage } from "@/lib/messages";

const COMPANY_TYPES: [string, string][] = [
  ["food", "Nhà hàng, quán cà phê"],
  ["retail", "Cửa hàng bán lẻ"],
  ["office", "Văn phòng"],
  ["other", "Khác"],
];

const SIZE_RANGES: [string, string][] = [
  ["under_10", "Dưới 10 người"],
  ["10_to_50", "10 – 50 người"],
  ["over_50", "Trên 50 người"],
];

// In screen order: the first one with an error receives the focus
const FIELD_ERRORS = {
  company_name: "Nhập tên công ty, tối đa 200 ký tự.",
  branch_name: "Nhập tên chi nhánh, tối đa 200 ký tự.",
  company_type: "Chọn loại hình.",
  size_range: "Chọn quy mô.",
  address: "Địa chỉ dài tối đa 200 ký tự.",
  representative_name: "Nhập tên người đại diện, tối đa 200 ký tự.",
  phone: "Nhập số điện thoại từ 8 đến 20 ký tự, không có chữ.",
  email: "Nhập email đúng dạng, ví dụ ten@congty.com.",
  password: "Mật khẩu cần từ 8 đến 128 ký tự.",
  password_again: "Hai mật khẩu chưa giống nhau.",
};

type FieldName = keyof typeof FIELD_ERRORS;
type FieldErrors = Partial<Record<FieldName, string>>;

const FIELD_NAMES = Object.keys(FIELD_ERRORS) as FieldName[];

export function RegisterForm() {
  const { register } = useAuth();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState("");
  const [isSending, setIsSending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const read = (name: FieldName) => String(data.get(name) ?? "").trim();

    function showErrors(next: FieldErrors) {
      setErrors(next);
      const first = FIELD_NAMES.find((name) => next[name]);
      if (first) form.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
    }

    // Spaces are part of a password, so it is never trimmed
    const password = String(data.get("password"));
    const invalid: Record<FieldName, boolean> = {
      company_name: !read("company_name"),
      branch_name: !read("branch_name"),
      company_type: !read("company_type"),
      size_range: !read("size_range"),
      address: false,
      representative_name: !read("representative_name"),
      phone: false,
      email: !read("email").includes("@"),
      password: password.length < 8,
      password_again: password !== String(data.get("password_again")),
    };
    const names = FIELD_NAMES.filter((name) => invalid[name]);
    setMessage("");
    showErrors(Object.fromEntries(names.map((name) => [name, FIELD_ERRORS[name]])));
    if (names.length > 0) return;

    setIsSending(true);
    try {
      await register({
        company_name: read("company_name"),
        branch_name: read("branch_name"),
        company_type: read("company_type"),
        size_range: read("size_range"),
        address: read("address") || null,
        representative_name: read("representative_name"),
        phone: read("phone") || null,
        email: read("email"),
        password,
      });
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      const rejected = FIELD_NAMES.filter((name) => name in error.fields);
      if (rejected.length === 0) {
        setMessage(errorMessage(error));
      } else {
        const text = (name: FieldName) => (error.code === "email_taken" ? errorMessage(error) : FIELD_ERRORS[name]);
        showErrors(Object.fromEntries(rejected.map((name) => [name, text(name)])));
      }
    } finally {
      setIsSending(false);
    }
  }

  return (
    <>
      <PageTitle>Đăng ký công ty</PageTitle>
      <form className="grid content-start gap-x-5 gap-y-4 @sm:grid-cols-2" onSubmit={submit} noValidate>
        <TextField label="Tên công ty" name="company_name" autoComplete="organization" error={errors.company_name} />
        <TextField label="Chi nhánh đầu tiên" name="branch_name" error={errors.branch_name} />
        <SelectField label="Loại hình" name="company_type" options={COMPANY_TYPES} error={errors.company_type} />
        <SelectField label="Quy mô" name="size_range" options={SIZE_RANGES} error={errors.size_range} />
        <div className="@sm:col-span-2">
          <TextField
            label="Địa chỉ (không bắt buộc)"
            name="address"
            autoComplete="street-address"
            error={errors.address}
          />
        </div>
        <TextField
          label="Người đại diện"
          name="representative_name"
          autoComplete="name"
          error={errors.representative_name}
        />
        <TextField
          label="Điện thoại (không bắt buộc)"
          name="phone"
          type="tel"
          autoComplete="tel"
          error={errors.phone}
        />
        <div className="@sm:col-span-2">
          <TextField
            label="Email"
            name="email"
            type="email"
            autoComplete="username"
            hint="Dùng để đăng nhập."
            error={errors.email}
          />
        </div>
        <TextField
          label="Mật khẩu"
          name="password"
          type="password"
          autoComplete="new-password"
          hint="Ít nhất 8 ký tự."
          error={errors.password}
        />
        <TextField
          label="Nhập lại mật khẩu"
          name="password_again"
          type="password"
          autoComplete="new-password"
          error={errors.password_again}
        />
        <p role="alert" className="text-red empty:hidden @sm:col-span-2">
          {message}
        </p>
        <div className="mt-2 grid justify-items-center gap-5 @sm:col-span-2">
          <Button primary disabled={isSending} className="w-full py-3.5 text-[17px]">
            {isSending ? "Đang tạo…" : "Tạo công ty"}
          </Button>
          <Link href="/login" className={`font-medium ${TEXT_LINK}`}>
            Tôi đã có tài khoản
          </Link>
        </div>
      </form>
    </>
  );
}
