import Link from "next/link";
import { useId, type ComponentProps, type ReactNode } from "react";

import { Icon, Mark, type IconName } from "@/components/icons";
import type { ApiError } from "@/lib/api";
import { errorMessage } from "@/lib/messages";

const CONTROL =
  "w-full rounded-[11px] border border-[#d3d4da] bg-white px-3 py-2.5 text-base aria-invalid:border-red";

function buttonClass(primary?: boolean, className = "") {
  const color = primary ? "bg-ink text-white hover:bg-[#3a3a3c]" : "bg-white shadow-control hover:bg-fill";
  return `inline-flex cursor-pointer items-center justify-center gap-2 rounded-[11px] px-4 py-2.5 font-semibold whitespace-nowrap disabled:cursor-default disabled:opacity-50 ${color} ${className}`;
}

export function Button({ primary, className, ...props }: ComponentProps<"button"> & { primary?: boolean }) {
  return <button className={buttonClass(primary, className)} {...props} />;
}

export function ButtonLink({ primary, className, ...props }: ComponentProps<typeof Link> & { primary?: boolean }) {
  return <Link className={buttonClass(primary, className)} {...props} />;
}

export const TEXT_LINK = "text-green underline-offset-3 hover:underline";

/** A small action next to a heading or a field. */
export function TextButton({ className = "", ...props }: ComponentProps<"button">) {
  return <button type="button" className={`cursor-pointer font-medium ${TEXT_LINK} ${className}`} {...props} />;
}

type FieldProps = { name: string; label: string; error?: string; hint?: string };

/** Next.js keeps earlier pages hidden in the DOM, so an id built from `name` would repeat. */
function useField({ name, error, hint }: FieldProps) {
  const id = useId();
  return {
    id,
    name,
    className: CONTROL,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error || hint ? `${id}-note` : undefined,
  };
}

function FieldFrame({ id, label, error, hint, children }: Omit<FieldProps, "name"> & { id: string; children: ReactNode }) {
  return (
    <div className="grid content-start gap-1.5">
      <label htmlFor={id} className="text-[13px] font-medium text-soft">
        {label}
      </label>
      {children}
      {(error || hint) && (
        <p id={`${id}-note`} className={`text-[13px] ${error ? "text-red" : "text-soft"}`}>
          {error || hint}
        </p>
      )}
    </div>
  );
}

export function TextField({ label, error, hint, name, ...props }: FieldProps & Omit<ComponentProps<"input">, "id">) {
  const field = useField({ name, label, error, hint });
  return (
    <FieldFrame id={field.id} label={label} error={error} hint={hint}>
      <input {...props} {...field} />
    </FieldFrame>
  );
}

export function SelectField({
  label,
  error,
  hint,
  name,
  options,
  emptyLabel,
  ...props
}: FieldProps &
  Omit<ComponentProps<"select">, "id"> & {
    options: [value: string, label: string][];
    /** Makes "nothing chosen" a valid answer. */
    emptyLabel?: string;
  }) {
  const field = useField({ name, label, error, hint });
  return (
    <FieldFrame id={field.id} label={label} error={error} hint={hint}>
      <select {...(props.value === undefined && { defaultValue: "" })} {...props} {...field}>
        <option value="" disabled={emptyLabel === undefined}>
          {emptyLabel ?? "Chọn"}
        </option>
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </FieldFrame>
  );
}

export function PageTitle({ children }: { children: ReactNode }) {
  return <h1 className="text-[28px] leading-[1.2] font-bold tracking-[-0.022em] text-balance">{children}</h1>;
}

/** Side margins of the public pages. Always centred, so wide screens stay even on both sides. */
export const PUBLIC_WIDTH = "mx-auto w-full max-w-[1360px] px-5 sm:px-8";

export function Brand({ href = "/" }: { href?: string }) {
  return (
    <Link
      href={href}
      className="flex items-center gap-2.5 justify-self-start text-[28px] leading-none font-bold tracking-[-0.03em]"
    >
      <Mark className="size-10" />
      Kíp
    </Link>
  );
}

type Choice<T extends string> = { value: T; label: string; count?: number };

/** A few choices side by side, one of them active. */
export function Segmented<T extends string>({
  label,
  choices,
  value,
  onChange,
}: {
  label: string;
  choices: Choice<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex max-w-full justify-self-start overflow-x-auto rounded-[11px] bg-fill-2 p-[3px]"
    >
      {choices.map((choice) => (
        <button
          key={choice.value}
          type="button"
          aria-pressed={value === choice.value}
          onClick={() => onChange(choice.value)}
          className="cursor-pointer rounded-[9px] px-3 py-1.5 text-[14px] font-medium whitespace-nowrap text-soft hover:text-ink aria-pressed:bg-white aria-pressed:text-ink aria-pressed:shadow-control"
        >
          {choice.label}
          {choice.count !== undefined && <span className="ml-1.5 opacity-70">{choice.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Tag({ tone = "plain", children }: { tone?: "plain" | "green" | "red"; children: ReactNode }) {
  const colors = { plain: "bg-fill text-soft", green: "bg-[#e0f5e5] text-green", red: "bg-[#ffe7e5] text-[#b3231a]" };
  return (
    <span className={`rounded-[8px] px-2.5 py-1 text-[12px] font-semibold whitespace-nowrap ${colors[tone]}`}>
      {children}
    </span>
  );
}

const AVATAR_COLORS = [
  "bg-[#dbe7fb] text-[#2c5599]",
  "bg-[#fbe3d3] text-[#8a4a1b]",
  "bg-[#dcf1e2] text-[#24693b]",
  "bg-[#efe0f3] text-[#73407f]",
  "bg-[#fbeec2] text-[#715309]",
  "bg-[#d8eef0] text-[#1d646b]",
];

const AVATAR_SIZES = {
  small: "size-[38px] text-[13px]",
  medium: "size-[46px] text-[15px]",
  large: "size-[84px] text-[28px]",
};

/** The same name always gets the same colour. Vietnamese names end with the given name, so take the last two words. */
export function Avatar({ name, size = "small" }: { name: string; size?: keyof typeof AVATAR_SIZES }) {
  const letters = name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((word) => word.charAt(0).toUpperCase());
  const hash = [...name].reduce((total, letter) => (total * 33 + letter.charCodeAt(0)) % 1_000_003, 0);
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-full font-semibold ${AVATAR_SIZES[size]} ${AVATAR_COLORS[hash % AVATAR_COLORS.length]}`}
    >
      {letters}
    </span>
  );
}

/** Someone in a list: picture, name, and one line about them. */
export function Person({ name, note, children }: { name: string; note?: ReactNode; children?: ReactNode }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <Avatar name={name} />
      <span className="min-w-0 leading-[1.35]">
        <span className="block truncate font-semibold">{children ?? name}</span>
        {note && <span className="block truncate text-[13px] text-soft">{note}</span>}
      </span>
    </span>
  );
}

export function ErrorNotice({ error, onRetry }: { error: ApiError; onRetry: () => void }) {
  return (
    <div role="alert" className="card flex flex-wrap items-center justify-between gap-4 px-6 py-4">
      <p className="text-red">{errorMessage(error)}</p>
      <Button type="button" onClick={onRetry}>
        Thử lại
      </Button>
    </div>
  );
}

/** Holds the place of a title and a list. Stays invisible for a moment, so fast answers do not flash. */
export function PageSkeleton() {
  return (
    <div role="status" className="skeleton grid gap-[18px]">
      <span className="sr-only">Đang tải…</span>
      <i className="my-1 h-7 w-48 rounded-full bg-fill-2" />
      <div className="card h-40" />
      <div className="card p-6">
        <GhostRows count={5} />
      </div>
    </div>
  );
}

/** Where each grey bar starts and ends, in percent. */
const GHOST_BARS = [
  [4, 46],
  [18, 40],
  [38, 44],
  [8, 34],
  [52, 40],
];

function GhostRows({ count, fades }: { count: number; fades?: boolean }) {
  return (
    <div aria-hidden className="grid gap-5">
      {GHOST_BARS.slice(0, count).map(([start, width], index) => (
        <div key={start} className="flex items-center gap-3" style={{ opacity: fades ? 1 - index * 0.3 : 1 }}>
          <i className="size-[38px] shrink-0 rounded-full bg-plan" />
          <i className="h-3 w-1/4 max-w-40 rounded-full bg-plan" />
          <span className="relative h-7 flex-1">
            <i
              className="absolute inset-y-0 rounded-[10px] bg-plan"
              style={{ left: `${start}%`, width: `${width}%` }}
            />
          </span>
        </div>
      ))}
    </div>
  );
}

/** Says why a list is empty and what to do next, under a faint outline of what will be there. */
export function EmptyState({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <section className="card grid justify-items-center gap-8 px-6 py-14 text-center sm:py-20">
      <div className="w-full max-w-[520px]">
        <GhostRows count={3} fades />
      </div>
      <div className="grid justify-items-center gap-2">
        <h2 className="text-[24px] leading-[1.25] font-bold tracking-[-0.02em] text-balance">{title}</h2>
        <p className="max-w-[52ch] text-[16px] text-pretty text-soft">{text}</p>
      </div>
      {children && <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3">{children}</div>}
    </section>
  );
}

export function WithIcon({ icon, children }: { icon: IconName; children: ReactNode }) {
  return (
    <>
      <Icon name={icon} />
      {children}
    </>
  );
}
