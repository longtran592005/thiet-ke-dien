import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { count, eq } from "drizzle-orm";
import {
  ArrowLeft,
  Blocks,
  CircleDot,
  Clock3,
  DoorOpen,
  Info,
  Layers,
  Lock,
  PlugZap,
  UserRound,
} from "lucide-react";
import { DeleteProjectButton } from "@/components/projects/delete-project-button";
import { RenameProjectForm } from "@/components/projects/rename-project-form";
import { Badge, RoleBadge } from "@/components/ui/badge";
import { getDb } from "@/lib/db";
import { floors, projects, user } from "@/lib/db/schema";
import { formatDateTime } from "@/lib/format";
import { categoryLabel, categoryShort } from "@/lib/projects/categories";
import { canDeleteProject, can, parseRole } from "@/lib/rbac";
import { requireCapability } from "@/lib/session";

export const metadata: Metadata = { title: "Chi tiết dự án" };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ProjectDetailPage({
  params,
}: PageProps<"/du-an/[id]">) {
  const session = await requireCapability("project:view");
  const role = parseRole(session.user.role);
  const { id } = await params;

  if (!UUID_PATTERN.test(id)) {
    notFound();
  }

  const db = getDb();
  const [project] = await db
    .select({
      id: projects.id,
      name: projects.name,
      description: projects.description,
      category: projects.category,
      version: projects.version,
      ownerId: projects.ownerId,
      ownerName: user.name,
      createdAt: projects.createdAt,
      updatedAt: projects.updatedAt,
    })
    .from(projects)
    .leftJoin(user, eq(projects.ownerId, user.id))
    .where(eq(projects.id, id))
    .limit(1);

  if (!project) {
    notFound();
  }

  const [floorCount] = await db
    .select({ total: count() })
    .from(floors)
    .where(eq(floors.projectId, project.id));

  const canEdit = can(role, "project:edit");
  const canDelete = canDeleteProject(role, session.user.id, project.ownerId);

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/du-an"
          className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-400 transition-colors hover:text-ink-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Tất cả dự án
        </Link>

        <div className="mt-3 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-ink-900 font-mono text-[15px] font-semibold text-signal-400">
              {categoryShort(project.category)}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="cyan">{categoryLabel(project.category)}</Badge>
                <Badge tone="neutral" className="font-mono">
                  v{project.version}
                </Badge>
                <RoleBadge role={role} />
              </div>
              <h1 className="mt-2 text-balance text-[27px] font-bold leading-tight tracking-[-0.02em] text-ink-900">
                {project.name}
              </h1>
              <p className="mt-1.5 max-w-2xl text-[13.5px] leading-relaxed text-ink-400">
                {project.description?.trim() || "Chưa có mô tả cho dự án này."}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {canDelete ? (
              <DeleteProjectButton
                projectId={project.id}
                projectName={project.name}
              />
            ) : null}
          </div>
        </div>
      </div>

      {!canEdit ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-ink-900/10 bg-white px-4 py-3 text-[12.5px] text-ink-400">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          Bạn đang ở chế độ <strong className="font-semibold text-ink-700">chỉ xem</strong>.
          Mọi thao tác chỉnh sửa và xuất hồ sơ thay đổi đều bị chặn ở server.
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          <section className="card overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-ink-900/8 px-5 py-4">
              <div>
                <h2 className="text-[14.5px] font-bold text-ink-900">Mặt bằng & hệ thống điện</h2>
                <p className="mt-0.5 text-[12px] text-ink-400">
                  Trình vẽ canvas với đơn vị mm, lưới và bắt điểm.
                </p>
              </div>
              <Badge tone="amber">Giai đoạn 2</Badge>
            </div>

            <div className="relative">
              <div className="paper-grid flex min-h-[360px] flex-col items-center justify-center px-6 py-12 text-center">
                <div className="mb-5 grid h-16 w-16 place-items-center rounded-2xl border border-ink-900/10 bg-white shadow-[var(--shadow-panel)]">
                  <Blocks className="h-6 w-6 text-wire-500" aria-hidden="true" />
                </div>
                <h3 className="text-[17px] font-bold tracking-[-0.01em] text-ink-900">
                  Trình vẽ đang được hoàn thiện
                </h3>
                <p className="mt-2 max-w-md text-[13px] leading-relaxed text-ink-400">
                  Ở giai đoạn 2, bạn sẽ vẽ tường, cửa, phòng, đặt thiết bị điện và nối
                  dây gấp khúc ngay tại đây. Dữ liệu được lưu tự động theo phiên bản.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-2">
                  <RoadmapChip icon={DoorOpen} label="Tường, cửa, phòng" />
                  <RoadmapChip icon={PlugZap} label="Thiết bị & dây" />
                  <RoadmapChip icon={Layers} label="Chia lộ, pha" />
                </div>
              </div>
              <div className="pointer-events-none absolute inset-0 opacity-[0.35]">
                <svg viewBox="0 0 720 420" fill="none" className="h-full w-full">
                  <rect x="40" y="40" width="640" height="340" rx="6" stroke="#29446B" strokeWidth="2" />
                  <path d="M250 40v160M250 280v100M430 40v100M430 200v180M40 230h160M540 140h140" stroke="#29446B" strokeWidth="1.4" />
                  <circle cx="250" cy="200" r="4" fill="#EDA32B" />
                  <circle cx="430" cy="200" r="4" fill="#EDA32B" />
                  <circle cx="430" cy="280" r="4" fill="#4FB7DD" />
                  <path d="M250 200h180v80" stroke="#EDA32B" strokeWidth="1.4" strokeDasharray="6 5" />
                </svg>
              </div>
            </div>
          </section>

          <section className="card p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-ink-400" aria-hidden="true" />
                <h2 className="text-[14.5px] font-bold text-ink-900">Tầng</h2>
              </div>
              <Badge tone="neutral">{floorCount?.total ?? 0} tầng</Badge>
            </div>
            <div className="mt-4 rounded-xl border border-dashed border-ink-900/15 bg-paper/60 px-4 py-8 text-center">
              <p className="text-[13px] font-semibold text-ink-700">Chưa có tầng nào</p>
              <p className="mx-auto mt-1 max-w-md text-[12px] leading-relaxed text-ink-400">
                Tầng sẽ được tạo cùng trình vẽ ở giai đoạn 2. Mỗi tầng có dữ liệu hình
                học riêng và số phiên bản để phát hiện xung đột.
              </p>
            </div>
          </section>
        </div>

        <aside className="space-y-5">
          <section className="card p-5">
            <div className="flex items-center gap-2">
              <Info className="h-4 w-4 text-ink-400" aria-hidden="true" />
              <h2 className="text-[14px] font-bold text-ink-900">Thông tin dự án</h2>
            </div>
            <dl className="mt-4 space-y-3 text-[12.5px]">
              <InfoRow icon={UserRound} label="Chủ sở hữu" value={project.ownerName ?? "—"} />
              <InfoRow icon={Clock3} label="Tạo lúc" value={formatDateTime(project.createdAt)} />
              <InfoRow icon={Clock3} label="Cập nhật" value={formatDateTime(project.updatedAt)} />
              <InfoRow icon={CircleDot} label="Phiên bản" value={`v${project.version}`} mono />
            </dl>
          </section>

          {canEdit ? (
            <section className="card p-5">
              <h2 className="text-[14px] font-bold text-ink-900">Quản lý dự án</h2>
              <p className="mt-1 text-[12px] leading-relaxed text-ink-400">
                Đổi tên không làm tăng phiên bản bản vẽ.
              </p>
              <div className="mt-3.5 space-y-3">
                <RenameProjectForm projectId={project.id} currentName={project.name} />
                <p className="text-[11px] leading-relaxed text-ink-400">
                  Xóa dự án sẽ xóa toàn bộ tầng và bản vẽ liên quan. Thao tác không thể
                  hoàn tác.
                </p>
              </div>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

function InfoRow({
  icon: Icon,
  label,
  value,
  mono,
}: {
  icon: typeof Info;
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-start gap-2.5">
      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-300" aria-hidden="true" />
      <dt className="w-[86px] shrink-0 text-ink-400">{label}</dt>
      <dd className={mono ? "font-mono text-ink-900" : "text-ink-900"}>{value}</dd>
    </div>
  );
}

function RoadmapChip({ icon: Icon, label }: { icon: typeof DoorOpen; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-ink-900/10 bg-white px-3 py-1 text-[11.5px] font-medium text-ink-600">
      <Icon className="h-3.5 w-3.5 text-ink-400" aria-hidden="true" />
      {label}
    </span>
  );
}
