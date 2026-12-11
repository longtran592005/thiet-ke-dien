import type { InputHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

type FieldProps = {
  label: string;
  name: string;
  error?: string;
  hint?: ReactNode;
  className?: string;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "name" | "className">;

export function Field({ label, name, error, hint, className, ...props }: FieldProps) {
  const describedBy = error ? `${name}-error` : hint ? `${name}-hint` : undefined;

  return (
    <div className={className}>
      <label htmlFor={name} className="label">
        {label}
      </label>
      <input
        id={name}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn("input", error && "input-error")}
        {...props}
      />
      {error ? (
        <p id={`${name}-error`} className="mt-1.5 text-[12.5px] font-medium text-danger-500">
          {error}
        </p>
      ) : hint ? (
        <p id={`${name}-hint`} className="mt-1.5 text-[12.5px] text-ink-400">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function SelectField({
  label,
  name,
  error,
  hint,
  className,
  children,
  defaultValue,
}: {
  label: string;
  name: string;
  error?: string;
  hint?: ReactNode;
  className?: string;
  children: ReactNode;
  defaultValue?: string;
}) {
  return (
    <div className={className}>
      <label htmlFor={name} className="label">
        {label}
      </label>
      <select
        id={name}
        name={name}
        defaultValue={defaultValue}
        aria-invalid={error ? true : undefined}
        className={cn("input cursor-pointer appearance-none pr-9", error && "input-error")}
      >
        {children}
      </select>
      {error ? (
        <p className="mt-1.5 text-[12.5px] font-medium text-danger-500">{error}</p>
      ) : hint ? (
        <p className="mt-1.5 text-[12.5px] text-ink-400">{hint}</p>
      ) : null}
    </div>
  );
}

export function TextareaField({
  label,
  name,
  error,
  hint,
  className,
  rows = 3,
  ...props
}: {
  label: string;
  name: string;
  error?: string;
  hint?: ReactNode;
  className?: string;
  rows?: number;
} & Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "name" | "className" | "rows">) {
  return (
    <div className={className}>
      <label htmlFor={name} className="label">
        {label}
      </label>
      <textarea
        id={name}
        name={name}
        rows={rows}
        aria-invalid={error ? true : undefined}
        className={cn("input resize-none", error && "input-error")}
        {...props}
      />
      {error ? (
        <p className="mt-1.5 text-[12.5px] font-medium text-danger-500">{error}</p>
      ) : hint ? (
        <p className="mt-1.5 text-[12.5px] text-ink-400">{hint}</p>
      ) : null}
    </div>
  );
}
