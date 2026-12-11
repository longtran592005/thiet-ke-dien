import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import { FolderOpen, Layers, PencilRuler, Plus } from "lucide-react";
import { createSampleProjectAction } from "@/app/actions/projects";
import { CreateProjectForm } from "@/components/projects/create-project-form";
import { ProjectCard } from "@/components/projects/project-card";
import { Badge } from "@/components/ui/badge";
import { getDb } from "@/lib/db";
import { projects, user } from "@/lib/db/schema";
import { can, parseRole } from "@/lib/rbac";
import { requireCapability } from "@/lib/session";

export const metadata: Metadata = { title: "Dự án" };

export default async function ProjectsPage() {
  const session = await requireCapability("project:view");
  const role = parseRole(session.user.role);

  const db = getDb();
  const rows = await db
    .select({
      id: projects.id,
      name: projects.name,
      description: projects.description,
      category: projects.category,
      version: projects.version,
      updatedAt: projects.updatedAt,
      ownerName: user.name,
    })
    .from(projects)
    .leftJoin(user, eq(projects.ownerId, user.id))
    .orderBy(desc(projects.updatedAt));

  const todayKey = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date());
  const updatedToday = rows.filter(
    (row) =>
      new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(
        row.updatedAt,
      ) === todayKey,
  ).length;

  const categories = new Set(rows.map((row) => row.category)).size;

  return (
    <div className="space-y-7">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Không gian làm việc</p>
          <h1 className="mt-1.5 text-[30px] font-bold tracking-[-0.02em] text-ink-900">
            Dự án
          </h1>
          <p className="mt-1 max-w-xl text-[13.5px] leading-relaxed text-ink-400">
            Quản lý mặt bằng và hệ thống điện của từng công trình. Mọi thay đổi được
            lưu theo phiên bản để tránh ghi đè khi nhiều người cùng sửa.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone="cyan">{rows.length} dự án</Badge>
          <Badge tone="amber">{role === "admin" ? "Toàn quyền" : "Thành viên"}</Badge>
        </div>
      </header>

      <section className="grid gap-3 sm:grid-cols-3">
        <div className="card flex items-center gap-3 px-4 py-3.5">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-paper-deep text-ink-700">
            <FolderOpen className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-400">
              Tổng dự án
            </p>
            <p className="font-mono text-[19px] font-semibold leading-tight text-ink-900">
              {rows.length}
            </p>
          </div>
        </div>
        <div className="card flex items-center gap-3 px-4 py-3.5">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-wire-300/20 text-wire-500">
            <PencilRuler className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-400">
              Cập nhật hôm nay
            </p>
            <p className="font-mono text-[19px] font-semibold leading-tight text-ink-900">
              {updatedToday}
            </p>
          </div>
        </div>
        <div className="card flex items-center gap-3 px-4 py-3.5">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-signal-300/25 text-signal-600">
            <Layers className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-400">
              Loại công trình
            </p>
            <p className="font-mono text-[19px] font-semibold leading-tight text-ink-900">
              {categories}
            </p>
          </div>
        </div>
      </section>

      {can(role, "project:create") ? <CreateProjectForm /> : null}

      {can(role, "project:create") ? (
        <section className="card p-5">
          <p className="eyebrow">Bắt đầu nhanh</p>
          <h2 className="mt-1.5 text-[15px] font-bold text-ink-900">
            Dự án mẫu — mở ra là vẽ tiếp được ngay
          </h2>
          <div className="mt-3.5 grid gap-3 sm:grid-cols-3">
            {[
              {
                kind: "apartment",
                title: "Căn hộ 2 phòng ngủ",
                detail: "Khách, 2 phòng ngủ, bếp — đủ lộ chiếu sáng/ổ cắm/điều hòa.",
              },
              {
                kind: "office",
                title: "Văn phòng",
                detail: "Khu làm việc chung + phòng họp, bàn ghế và ổ cắm theo hàng.",
              },
              {
                kind: "workshop",
                title: "Nhà xưởng",
                detail: "3 động cơ ba pha, chiếu sáng nhà xưởng, ổ cắm xưởng.",
              },
            ].map((sample) => (
              <form
                key={sample.kind}
                action={createSampleProjectAction}
                className="rounded-xl border border-ink-900/10 bg-paper/60 p-4"
              >
                <input type="hidden" name="kind" value={sample.kind} />
                <p className="text-[13.5px] font-bold text-ink-900">{sample.title}</p>
                <p className="mt-1 min-h-[2.6em] text-[12px] leading-relaxed text-ink-400">
                  {sample.detail}
                </p>
                <button
                  type="submit"
                  className="mt-3 w-full rounded-xl bg-ink-900 px-3 py-2 text-[12.5px] font-semibold text-white transition-colors hover:bg-ink-800"
                >
                  Tạo dự án mẫu
                </button>
              </form>
            ))}
          </div>
        </section>
      ) : null}

      {rows.length === 0 ? (
        <EmptyProjects canCreate={can(role, "project:create")} />
      ) : (
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </section>
      )}
    </div>
  );
}

function EmptyProjects({ canCreate }: { canCreate: boolean }) {
  return (
    <section className="card relative overflow-hidden px-6 py-14 text-center">
      <div aria-hidden="true" className="paper-grid absolute inset-0 opacity-60" />
      <div className="relative mx-auto max-w-md">
        <div className="mx-auto mb-5 grid h-16 w-16 place-items-center rounded-2xl border border-ink-900/10 bg-white shadow-[var(--shadow-panel)]">
          <Plus className="h-6 w-6 text-signal-600" aria-hidden="true" />
        </div>
        <h2 className="text-[19px] font-bold tracking-[-0.01em] text-ink-900">
          Chưa có dự án nào
        </h2>
        <p className="mt-2 text-[13.5px] leading-relaxed text-ink-400">
          {canCreate
            ? "Mở mục “Tạo dự án mới” phía trên để bắt đầu với mặt bằng đầu tiên. Trình vẽ và thiết bị sẽ có ở giai đoạn tiếp theo."
            : "Bạn đang ở chế độ chỉ xem. Liên hệ quản trị viên để được cấp quyền tạo dự án."}
        </p>
      </div>
    </section>
  );
}
