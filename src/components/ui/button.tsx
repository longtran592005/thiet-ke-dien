import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "dark";
type Size = "sm" | "md" | "lg";

const VARIANTS: Record<Variant, string> = {
  primary:
    "bg-signal-500 text-ink-950 shadow-[0_10px_24px_-12px_rgba(237,163,43,0.9)] hover:bg-signal-400 active:bg-signal-600",
  secondary:
    "border border-ink-900/12 bg-white text-ink-900 shadow-[0_1px_2px_rgba(8,17,32,0.04)] hover:border-ink-900/22 hover:bg-paper",
  ghost: "text-ink-700 hover:bg-ink-900/6",
  danger: "bg-danger-500 text-white hover:bg-danger-500/90",
  dark: "bg-ink-900 text-white hover:bg-ink-800",
};

const SIZES: Record<Size, string> = {
  sm: "h-9 px-3.5 text-[13px] gap-1.5",
  md: "h-11 px-5 text-sm gap-2",
  lg: "h-12 px-6 text-[15px] gap-2",
};

export function buttonClass({
  variant = "primary",
  size = "md",
  className,
}: {
  variant?: Variant;
  size?: Size;
  className?: string;
} = {}): string {
  return cn(
    "inline-flex items-center justify-center rounded-xl font-semibold transition-colors disabled:pointer-events-none disabled:opacity-50",
    VARIANTS[variant],
    SIZES[size],
    className,
  );
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
}) {
  return (
    <button
      type={type}
      className={buttonClass({ variant, size, className })}
      {...props}
    />
  );
}
