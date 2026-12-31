"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import { useAuth } from "@/components/auth-provider";
import { Button, PageTitle, TEXT_LINK, TextField } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { errorMessage } from "@/lib/messages";

export function LoginForm() {
  const { login } = useAuth();
  const [message, setMessage] = useState("");
  const [isSending, setIsSending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email")).trim();
    const password = String(data.get("password"));
    if (!email || !password) {
      setMessage("Nhập email và mật khẩu.");
      return;
    }

    setMessage("");
    setIsSending(true);
    try {
      await login({ email, password });
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      // An address the API cannot read is simply a wrong login here
      setMessage(errorMessage(error.code === "invalid_input" ? new ApiError("wrong_credentials") : error));
    } finally {
      setIsSending(false);
    }
  }

  return (
    <div className="mx-auto grid w-full max-w-[400px] gap-7">
      <PageTitle>Đăng nhập</PageTitle>
      <form className="grid gap-4" onSubmit={submit} noValidate>
        <TextField label="Email" name="email" type="email" autoComplete="username" />
        <TextField label="Mật khẩu" name="password" type="password" autoComplete="current-password" />
        <p role="alert" className="text-red empty:hidden">
          {message}
        </p>
        <Button primary disabled={isSending} className="mt-2 py-3.5 text-[17px]">
          {isSending ? "Đang đăng nhập…" : "Đăng nhập"}
        </Button>
      </form>
      <p className="text-center">
        Chưa có công ty trên Kíp?{" "}
        <Link href="/register" className={`font-medium ${TEXT_LINK}`}>
          Đăng ký công ty
        </Link>
      </p>
    </div>
  );
}
