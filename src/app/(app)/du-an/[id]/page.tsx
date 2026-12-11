import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq, isNull } from "drizzle-orm";
import { ArrowLeft, CircleDot, Clock3, Info, Layers, Lock, UserRound } from "lucide-react";
import { CreateFloorForm } from "@/components/editor/create-floor-form";
import { ElectricalPanel } from "@/components/editor/electrical-panel";
import { FloorplanEditor } from "@/components/editor/floorplan-editor";
import { duplicateProjectAction, transferProjectOwnerAction } from "@/app/actions/projects";
import { DeleteProjectButton } from "@/components/projects/delete-project-button";
import { RenameProjectForm } from "@/components/projects/rename-project-form";
import { Badge, RoleBadge } from "@/components/ui/badge";
import { cn } from "@/lib/cn";
import { getDb } from "@/lib/db";
import { floors, projects, user } from "@/lib/db/schema";
import { formatDateTime } from "@/lib/format";
import { EMPTY_FLOOR_DATA, migrateFloorData, type FloorData } from "@/lib/floorplan/model";
import { floorDataSchema } from "@/lib/floorplan/schema";
import { categoryLabel, categoryShort } from "@/lib/projects/categories";
import { canDeleteProject, can, canEditProjectDrawing, canModifyProject, parseRole } from "@/lib/rbac";
import { requireCapability } from "@/lib/session";

export const metadata: Metadata = { title: "Chi tiết dự án" };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ProjectDetailPage({
  params,
  searchParams,
}: PageProps<"/du-an/[id]">) {
  const session = await requireCapability("project:view");
  const role = parseRole(session.user.role);
  const { id } = await params;
  const query = await searchParams;
  const requestedFloorId = typeof query.floor === "string" ? query.floor : null;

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

  const floorRows = await db
    .select({
      id: floors.id,
      name: floors.name,
      level: floors.level,
      data: floors.data,
      version: floors.version,
    })
    .from(floors)
    .where(eq(floors.projectId, project.id))
    .orderBy(asc(floors.level), asc(floors.createdAt));

  const activeFloor =
    floorRows.find((floor) => floor.id === requestedFloorId) ?? floorRows[0] ?? null;

  const parsedFloorData = activeFloor ? floorDataSchema.safeParse(activeFloor.data) : null;
  const activeFloorData: FloorData = parsedFloorData?.success
    ? migrateFloorData(parsedFloorData.data as unknown as FloorData)
    : EMPTY_FLOOR_DATA;

  const canEdit = can(role, "project:edit");
  const canEditDrawing = canEditProjectDrawing(role, session.user.id, project.ownerId);
  const canModify = canModifyProject(role, session.user.id, project.ownerId);
  const canDelete = canDeleteProject(role, session.user.id, project.ownerId);
  const activeUsers =
    role === "admin"
      ? await db
          .select({ id: user.id, name: user.name, email: user.email })
          .from(user)
          .where(isNull(user.disabledAt))
          .orderBy(asc(user.name))
      : [];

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
          Mọi thao tác chỉnh sửa đều bị chặn ở server.
        </div>
      ) : null}

      <section className="card p-5">
        <div className="flex flex-wrap items-center gap-2">
          <Layers className="h-4 w-4 text-ink-400" aria-hidden="true" />
          <h2 className="text-[14.5px] font-bold text-ink-900">Các tầng của dự án</h2>
          <Badge tone="neutral">{floorRows.length} tầng</Badge>
        </div>

        {floorRows.length > 0 ? (
          <div className="mt-3.5 flex flex-wrap gap-1.5">
            {floorRows.map((floor) => (
              <Link
                key={floor.id}
                href={`/du-an/${project.id}?floor=${floor.id}`}
                aria-current={activeFloor?.id === floor.id ? "page" : undefined}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-[12px] font-semibold transition-colors",
                  activeFloor?.id === floor.id
                    ? "border-ink-900 bg-ink-900 text-white"
                    : "border-ink-900/12 bg-white text-ink-700 hover:border-ink-900/25",
                )}
              >
                {floor.name}
                <span className="ml-1.5 font-mono text-[10px] opacity-60">
                  v{floor.version}
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-[12.5px] text-ink-400">
            Dự án chưa có tầng nào. Tạo tầng đầu tiên để bắt đầu vẽ mặt bằng.
          </p>
        )}

        {canEditDrawing ? <CreateFloorForm projectId={project.id} /> : null}
      </section>

      {activeFloor ? (
        <>
          <FloorplanEditor
            key={activeFloor.id}
            projectId={project.id}
            projectName={project.name}
            userEmail={session.user.email}
            floorId={activeFloor.id}
            floorName={activeFloor.name}
            initialData={activeFloorData}
            initialVersion={activeFloor.version}
            canEdit={canEditDrawing}
          />
          <ElectricalPanel canEdit={canEditDrawing} />
        </>
      ) : (
        <section className="card px-6 py-12 text-center">
          <p className="text-[15px] font-bold text-ink-900">Chưa có bản vẽ để hiển thị</p>
          <p className="mx-auto mt-1.5 max-w-md text-[12.5px] leading-relaxed text-ink-400">
            {canEditDrawing
              ? "Tạo tầng ở mục phía trên — trình vẽ sẽ hiện ra ngay để bạn vẽ tường, đặt cửa và kéo thả thiết bị."
              : "Chủ dự án hoặc quản trị viên cần tạo tầng trước; khi đó bản vẽ sẽ hiện tại đây ở chế độ chỉ xem."}
          </p>
        </section>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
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

        {role !== "viewer" ? (
          <section className="card p-5">
            <h2 className="text-[14px] font-bold text-ink-900">Quản lý dự án</h2>
            <p className="mt-1 text-[12px] leading-relaxed text-ink-400">
              Mọi tài khoản đang hoạt động xem được dự án; chỉ chủ dự án hoặc admin
              sửa được. Nhân bản tạo bản sao thuộc về bạn.
            </p>
            <div className="mt-3.5 space-y-3">
              <form action={duplicateProjectAction}>
                <input type="hidden" name="projectId" value={project.id} />
                <button
                  type="submit"
                  className="w-full rounded-xl border border-ink-900/12 bg-white px-3.5 py-2.5 text-[13px] font-semibold text-ink-700 transition-colors hover:border-ink-900/22 hover:bg-paper"
                >
                  Nhân bản dự án
                </button>
              </form>

              {canModify ? (
                <RenameProjectForm projectId={project.id} currentName={project.name} />
              ) : (
                <p className="text-[11.5px] leading-relaxed text-ink-400">
                  Bạn không phải chủ dự án nên không đổi tên/xoá được dự án này.
                </p>
              )}

              {role === "admin" ? (
                <form
                  action={transferProjectOwnerAction}
                  className="space-y-2 rounded-xl border border-ink-900/8 bg-paper/50 p-3.5"
                >
                  <input type="hidden" name="projectId" value={project.id} />
                  <label className="block">
                    <span className="label">Chuyển chủ dự án (admin)</span>
                    <select
                      name="newOwnerId"
                      required
                      defaultValue={project.ownerId ?? ""}
                      className="input cursor-pointer"
                    >
                      {activeUsers.map((member) => (
                        <option key={member.id} value={member.id}>
                          {member.name} — {member.email}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="submit"
                    className="rounded-xl border border-ink-900/12 bg-white px-3.5 py-2 text-[12.5px] font-semibold text-ink-700 transition-colors hover:border-ink-900/22"
                  >
                    Chuyển chủ dự án
                  </button>
                </form>
              ) : null}

              {canDelete ? (
                <p className="text-[11px] leading-relaxed text-ink-400">
                  Xóa dự án (nút phía trên) sẽ xóa toàn bộ tầng và bản vẽ liên quan.
                  Thao tác không thể hoàn tác.
                </p>
              ) : null}
            </div>
          </section>
        ) : null}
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
