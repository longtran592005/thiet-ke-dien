"use client";

import type { ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { buttonClass } from "@/components/ui/button";

export function SubmitButton({
  children,
  pending,
  pendingText = "Đang xử lý…",
  variant = "primary",
  size = "md",
  className,
  disabled,
}: {
  children: ReactNode;
  pending?: boolean;
  pendingText?: string;
  variant?: "primary" | "secondary" | "ghost" | "danger" | "dark";
  size?: "sm" | "md" | "lg";
  className?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="submit"
      disabled={pending || disabled}
      className={buttonClass({ variant, size, className })}
    >
      {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
      {pending ? pendingText : children}
    </button>
  );
}
