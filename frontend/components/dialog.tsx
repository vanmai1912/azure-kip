"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

import { Icon } from "@/components/icons";

const SIZES = { small: "max-w-[480px]", medium: "max-w-[620px]", wide: "max-w-[880px]" };

type Props = { title: string; size?: keyof typeof SIZES; onClose: () => void; children: ReactNode };

/** Render it only while it should be open, and outside of any other form. */
export function Dialog({ title, size = "small", onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    ref.current?.showModal();
    ref.current?.querySelector<HTMLElement>("input:not([type=hidden]), select")?.focus();
  }, []);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby={titleId}
      className={`m-auto w-[calc(100%-24px)] rounded-[20px] p-5 text-ink shadow-pop backdrop:bg-black/35 sm:p-7 ${SIZES[size]}`}
    >
      <div className="mb-5 flex items-center justify-between gap-4">
        <h2 id={titleId} className="text-[22px] font-bold tracking-[-0.02em]">
          {title}
        </h2>
        <button
          type="button"
          aria-label="Đóng"
          onClick={() => ref.current?.close()}
          className="grid size-9 cursor-pointer place-items-center rounded-full bg-fill text-soft hover:bg-fill-2"
        >
          <Icon name="close" />
        </button>
      </div>
      {children}
    </dialog>
  );
}
