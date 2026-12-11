import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { parseRole, ROLE_LABELS, type Role } from "@/lib/rbac";

export function RoleBadge({ role, className }: { role: Role | string; className?: string }) {
  const parsed = parseRole(role);
  const styles: Record<Role, string> = {
    admin: "border-signal-400/50 bg-signal-300/15 text-signal-600",
    engineer: "border-wire-400/40 bg-wire-300/15 text-[#1b6079]",
    viewer: "border-ink-900/10 bg-ink-900/5 text-ink-400",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold tracking-wide",
        styles[parsed],
        className,
      )}
    >
      {ROLE_LABELS[parsed]}
    </span>
  );
}

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: "neutral" | "amber" | "cyan" | "green" | "red";
  className?: string;
}) {
  const tones = {
    neutral: "border-ink-900/10 bg-ink-900/5 text-ink-400",
    amber: "border-signal-400/40 bg-signal-300/15 text-signal-600",
    cyan: "border-wire-400/35 bg-wire-300/15 text-[#1b6079]",
    green: "border-leaf-500/25 bg-leaf-100 text-[#1d6b4a]",
    red: "border-danger-500/25 bg-danger-100 text-[#8f2b2b]",
  } as const;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
