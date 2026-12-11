import Link from "next/link";
import { ArrowUpRight, FileClock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatDateTime, initials } from "@/lib/format";
import { categoryLabel, categoryShort } from "@/lib/projects/categories";

export type ProjectCardData = {
  id: string;
  name: string;
  description: string | null;
  category: string;
  version: number;
  updatedAt: Date;
  ownerName: string | null;
};

export function ProjectCard({ project }: { project: ProjectCardData }) {
  return (
    <Link
      href={`/du-an/${project.id}`}
      className="group card relative flex flex-col overflow-hidden p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-signal-400/50 hover:shadow-[var(--shadow-lift)]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-ink-900 font-mono text-[13px] font-semibold tracking-wide text-signal-400">
            {categoryShort(project.category)}
          </span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-400">
              {categoryLabel(project.category)}
            </p>
            <p className="text-[11px] text-ink-300">Mã bản vẽ · {project.id.slice(0, 8)}</p>
          </div>
        </div>
        <Badge tone="neutral" className="font-mono">
          v{project.version}
        </Badge>
      </div>

      <h3 className="mt-4 line-clamp-2 text-[16px] font-bold leading-snug tracking-[-0.01em] text-ink-900 group-hover:text-ink-950">
        {project.name}
      </h3>
      <p className="mt-1.5 line-clamp-2 min-h-[2.4em] text-[12.5px] leading-relaxed text-ink-400">
        {project.description?.trim() || "Chưa có mô tả cho dự án này."}
      </p>

      <div className="mt-5 flex items-center justify-between border-t border-ink-900/8 pt-3.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-paper-deep text-[10px] font-bold text-ink-700">
            {initials(project.ownerName ?? "—")}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[11.5px] font-semibold text-ink-700">
              {project.ownerName ?? "Chưa có chủ sở hữu"}
            </p>
            <p className="flex items-center gap-1 text-[10.5px] text-ink-400">
              <FileClock className="h-3 w-3" aria-hidden="true" />
              {formatDateTime(project.updatedAt)}
            </p>
          </div>
        </div>
        <ArrowUpRight
          className="h-4 w-4 shrink-0 text-ink-300 transition-colors group-hover:text-signal-600"
          aria-hidden="true"
        />
      </div>
    </Link>
  );
}
