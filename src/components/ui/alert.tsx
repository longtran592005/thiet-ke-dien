import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { cn } from "@/lib/cn";

const TONES = {
  error: {
    wrap: "border-danger-500/25 bg-danger-100 text-[#8f2b2b]",
    icon: AlertTriangle,
  },
  success: {
    wrap: "border-leaf-500/25 bg-leaf-100 text-[#1d6b4a]",
    icon: CheckCircle2,
  },
  info: {
    wrap: "border-wire-400/30 bg-[#eaf6fb] text-[#1b6079]",
    icon: Info,
  },
} as const;

export function Alert({
  tone = "info",
  children,
  className,
}: {
  tone?: keyof typeof TONES;
  children: ReactNode;
  className?: string;
}) {
  const { wrap, icon: Icon } = TONES[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-[13px] font-medium leading-relaxed",
        wrap,
        className,
      )}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}
