"use client";

import { useState } from "react";

import { useAuth } from "@/components/auth-provider";
import { ApiError } from "@/lib/api";
import { errorMessage } from "@/lib/messages";

export function LogoutButton({ className = "" }: { className?: string }) {
  const { logout } = useAuth();
  const [message, setMessage] = useState("");

  async function click() {
    setMessage("");
    try {
      await logout();
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      setMessage(errorMessage(error));
    }
  }

  return (
    <>
      <button type="button" onClick={click} className={`cursor-pointer text-left font-medium ${className}`}>
        Đăng xuất
      </button>
      <p role="alert" className="px-3 pb-2 text-[13px] text-red empty:hidden">
        {message}
      </p>
    </>
  );
}
