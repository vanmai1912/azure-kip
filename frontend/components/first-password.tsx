"use client";

import type { FormEvent } from "react";

import { useAuth } from "@/components/auth-provider";
import { LogoutButton } from "@/components/logout-button";
import { Brand, Button, PageTitle, TextField } from "@/components/ui";
import { useSubmit } from "@/hooks/use-submit";
import { ApiError, setFirstPassword } from "@/lib/api";

/** Shown in place of every page while the account still has a temporary password. */
export function FirstPassword() {
  const { state, reload } = useAuth();
  const { errors, message, isSending, submit } = useSubmit();
  if (state.status !== "signed-in") return null;

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const password = String(data.get("password"));
    submit(event.currentTarget, async () => {
      if (password !== String(data.get("password_again"))) {
        throw new ApiError("invalid_input", { password_again: "different" });
      }
      await setFirstPassword(password);
      await reload();
    });
  }

  return (
    <div className="mx-auto grid min-h-dvh w-full max-w-[500px] content-start gap-8 px-4 py-6">
      <header className="flex items-center justify-between gap-4">
        <Brand />
        <LogoutButton className="text-soft hover:text-ink" />
      </header>
      <main className="card grid gap-6 p-6 sm:mt-[8vh] sm:p-9">
        <div className="grid gap-2">
          <PageTitle>Đặt mật khẩu của bạn</PageTitle>
          <p className="text-soft">Bạn đang dùng mật khẩu tạm do quản lý đưa. Đặt mật khẩu riêng để chỉ mình bạn biết.</p>
        </div>
        <form className="grid gap-4" onSubmit={save} noValidate>
          {/* Lets the password manager save the new password under the right account */}
          <input type="hidden" name="username" autoComplete="username" value={state.me.email} readOnly />
          <TextField
            label="Mật khẩu mới"
            name="password"
            type="password"
            autoComplete="new-password"
            hint="Ít nhất 8 ký tự."
            error={errors.password}
          />
          <TextField
            label="Nhập lại mật khẩu mới"
            name="password_again"
            type="password"
            autoComplete="new-password"
            error={errors.password_again}
          />
          <p role="alert" className="text-red empty:hidden">
            {message}
          </p>
          <Button primary disabled={isSending}>
            {isSending ? "Đang lưu…" : "Lưu và vào Kíp"}
          </Button>
        </form>
      </main>
    </div>
  );
}
