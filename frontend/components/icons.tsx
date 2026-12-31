const PATHS = {
  clock: "M10 2.8a7.2 7.2 0 1 0 0 14.4 7.2 7.2 0 0 0 0-14.4M10 5.8V10l2.8 1.8",
  people:
    "M7.4 4.1a2.9 2.9 0 1 0 0 5.8 2.9 2.9 0 0 0 0-5.8M2.2 16c.4-3 2.4-4.6 5.2-4.6s4.8 1.6 5.2 4.6M13 4.4a2.7 2.7 0 0 1 0 5.1M14.8 11.8c1.7.6 2.7 2 3 4.2",
  calendar: "M6 4h8a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3M3 8.2h14M7 2.5v3M13 2.5v3",
  phone:
    "M4 3.5h3l1.4 3.7L6.6 8.6a10 10 0 0 0 4.8 4.8l1.4-1.8 3.7 1.4v3c0 .6-.5 1-1 1C8.7 17 3 11.3 3 4.5c0-.5.4-1 1-1z",
  edit: "m4 13.5 9-9 2.5 2.5-9 9L3.5 16.5z",
  plus: "M10 4v12M4 10h12",
  search: "M9 3.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11M13.2 13.2l3.6 3.6",
  left: "m12 5-5 5 5 5",
  right: "m8 5 5 5-5 5",
  upDown: "m7 8 3-3 3 3M7 12l3 3 3-3",
  check: "m4.5 10.5 3.7 3.7 7.3-8",
  close: "m5 5 10 10M15 5 5 15",
};

export type IconName = keyof typeof PATHS;

/** Decorative: the text next to it, or an aria-label, says the same. */
export function Icon({ name, className = "size-5" }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

/** Three shifts of a day, one under the other. */
export function Mark({ className = "size-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 30 30" aria-hidden className={`shrink-0 ${className}`}>
      <rect width="30" height="30" rx="8.5" fill="#1f8a3f" />
      <path d="M8 9h9M8 15h14M13 21h9" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" />
    </svg>
  );
}
