"use client";

import { useState } from "react";

import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { errorMessage } from "@/lib/messages";

export function LogoutButton() {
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
    <div className="flex flex-wrap-reverse items-center justify-end gap-x-4 gap-y-2">
      <p role="alert" className="text-red empty:hidden">
        {message}
      </p>
      <Button type="button" onClick={click}>
        Đăng xuất
      </Button>
    </div>
  );
}
