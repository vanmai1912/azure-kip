"use client";

import { useEffect, useRef, type ReactNode } from "react";

type Props = {
  label: string;
  /** What is always visible. */
  trigger: ReactNode;
  triggerClass: string;
  /** Where the panel opens. */
  panelClass: string;
  className?: string;
  children: ReactNode;
};

/** A small panel that opens from a button and closes after a choice, a click elsewhere, or Escape. */
export function Menu({ label, trigger, triggerClass, panelClass, className = "", children }: Props) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const close = () => ref.current?.removeAttribute("open");
    const onClick = (event: MouseEvent) => {
      if (event.target instanceof Node && !ref.current?.contains(event.target)) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <details ref={ref} className={`relative ${className}`}>
      <summary aria-label={label} className={`cursor-pointer list-none ${triggerClass}`}>
        {trigger}
      </summary>
      <div
        className={`absolute z-20 grid gap-0.5 rounded-[14px] bg-white p-1.5 shadow-pop ${panelClass}`}
        onClick={(event) => {
          if (event.target instanceof Element && event.target.closest("a")) ref.current?.removeAttribute("open");
        }}
      >
        {children}
      </div>
    </details>
  );
}
