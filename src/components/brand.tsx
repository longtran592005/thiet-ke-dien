import { cn } from "@/lib/cn";

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className={cn("h-10 w-10", className)}
    >
      <rect
        x="1.25"
        y="1.25"
        width="45.5"
        height="45.5"
        rx="12"
        fill="#081120"
        stroke="#F7BD5C"
        strokeWidth="1.6"
      />
      <path
        d="M10 24.5 24 11l14 13.5"
        stroke="#F7BD5C"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M14 24v13h20V24"
        stroke="#8BD4EE"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.85"
      />
      <path
        d="m25.6 19.5-4.1 7h4.4l-2.2 6.6 6-8.4h-4.5l2.4-5.2h-2Z"
        fill="#F7BD5C"
      />
      <circle cx="14" cy="38" r="1.7" fill="#4FB7DD" />
      <circle cx="34" cy="38" r="1.7" fill="#4FB7DD" />
    </svg>
  );
}

export function Brand({
  subtitle = "Bản vẽ & hệ thống điện",
  inverted = false,
  className,
}: {
  subtitle?: string;
  inverted?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <BrandMark />
      <div className="leading-tight">
        <p
          className={cn(
            "text-[15px] font-bold tracking-tight",
            inverted ? "text-white" : "text-ink-900",
          )}
        >
          Thiết Kế Điện
        </p>
        <p
          className={cn(
            "text-[11px] font-medium tracking-[0.04em]",
            inverted ? "text-ink-300" : "text-ink-400",
          )}
        >
          {subtitle}
        </p>
      </div>
    </div>
  );
}
