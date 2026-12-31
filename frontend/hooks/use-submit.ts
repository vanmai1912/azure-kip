"use client";

import { useState } from "react";

import { useAuth } from "@/components/auth-provider";
import { ApiError } from "@/lib/api";
import { fieldMessages, type FieldMessages } from "@/lib/field-messages";
import { errorMessage } from "@/lib/messages";

/** Sends a form once at a time and turns the API's answer into messages next to the fields. */
export function useSubmit() {
  const { reload: checkLogin } = useAuth();
  const [errors, setErrors] = useState<FieldMessages>({});
  const [message, setMessage] = useState("");
  const [isSending, setIsSending] = useState(false);

  async function submit(form: HTMLElement | null, request: () => Promise<void>): Promise<void> {
    setErrors({});
    setMessage("");
    setIsSending(true);
    try {
      await request();
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      // Signed out elsewhere: the login gate takes over from here
      if (error.code === "not_authenticated") return await checkLogin();
      const next = fieldMessages(error);
      setErrors(next);
      if (Object.keys(next).length === 0) setMessage(errorMessage(error));
      // The invalid fields are marked after the next render
      setTimeout(() => form?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
    } finally {
      setIsSending(false);
    }
  }

  return { errors, message, isSending, submit };
}
