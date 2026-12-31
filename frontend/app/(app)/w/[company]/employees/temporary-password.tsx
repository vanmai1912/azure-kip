"use client";

import { useState } from "react";

import { Button } from "@/components/ui";
import { SITE_URL } from "@/lib/site";

/** Shown once, right after the API made it. Only a hash is stored. */
export function TemporaryPassword({ email, password }: { email: string; password: string }) {
  const [note, setNote] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(`Kíp: ${SITE_URL}/login\nEmail: ${email}\nMật khẩu tạm: ${password}`);
      setNote("Đã sao chép.");
    } catch {
      setNote("Không sao chép được. Hãy chọn và chép tay.");
    }
  }

  return (
    <div className="grid gap-5 rounded-[16px] bg-fill p-5 text-left">
      <dl className="grid gap-3">
        <div>
          <dt className="text-[13px] text-soft">Email</dt>
          <dd className="font-medium break-all">{email}</dd>
        </div>
        <div>
          <dt className="text-[13px] text-soft">Mật khẩu tạm</dt>
          <dd className="font-mono text-[22px] tracking-[0.02em] sm:text-[26px]">{password}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button type="button" onClick={copy}>
          Sao chép để gửi
        </Button>
        <p role="status" className="text-soft">
          {note}
        </p>
      </div>
      <p className="text-[13px] text-pretty text-soft">
        Mật khẩu này chỉ hiện một lần. Khi đăng nhập lần đầu, người nhận sẽ đặt mật khẩu của riêng mình.
      </p>
    </div>
  );
}
