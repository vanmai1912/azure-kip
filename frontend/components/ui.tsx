import Link from "next/link";
import { useId, type ComponentProps, type ReactNode } from "react";

const CONTROL =
  "w-full rounded-[11px] border border-[#c7c7cc] px-3 py-2 text-base aria-invalid:border-red";

function buttonClass(primary?: boolean, className = "") {
  const color = primary ? "bg-ink text-white hover:bg-[#3a3a3c]" : "bg-fill-2 hover:bg-[#dedee3]";
  return `cursor-pointer rounded-full px-[18px] py-2 font-medium disabled:cursor-default disabled:opacity-50 ${color} ${className}`;
}

export function Button({ primary, className, ...props }: ComponentProps<"button"> & { primary?: boolean }) {
  return <button className={buttonClass(primary, className)} {...props} />;
}

export function ButtonLink({ primary, className, ...props }: ComponentProps<typeof Link> & { primary?: boolean }) {
  return <Link className={buttonClass(primary, className)} {...props} />;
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
      <label htmlFor={id} className="text-[13px] text-soft">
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
  ...props
}: FieldProps & Omit<ComponentProps<"select">, "id"> & { options: [value: string, label: string][] }) {
  const field = useField({ name, label, error, hint });
  return (
    <FieldFrame id={field.id} label={label} error={error} hint={hint}>
      <select defaultValue="" {...props} {...field}>
        <option value="" disabled>
          Chọn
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
  return <h1 className="text-[34px] leading-[1.18] font-bold tracking-[-0.02em] text-balance">{children}</h1>;
}

/** Side margins of every page: content fills a laptop screen and stops growing on very wide ones. */
export const PAGE_WIDTH = "mx-auto w-full max-w-[1760px] px-5 md:px-10 xl:px-16";

export function Brand() {
  return (
    <Link href="/" className="justify-self-start text-[24px] leading-[1.1] font-bold tracking-[-0.03em]">
      Kíp
    </Link>
  );
}
