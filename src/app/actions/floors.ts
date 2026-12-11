"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { floors, projects } from "@/lib/db/schema";
import type { FormState } from "@/lib/forms";
import { EMPTY_FLOOR_DATA } from "@/lib/floorplan/model";
import {
  createFloorSchema,
  saveFloorSchema,
} from "@/lib/floorplan/schema";
import { canEditProjectDrawing, parseRole } from "@/lib/rbac";
import { requireSession } from "@/lib/session";
import { fieldErrorsFrom, formString } from "@/lib/validation";

export async function createFloorAction(
  _prevState: FormState,
  formData: FormData,
): Promise<FormState> {
  const session = await requireSession();

  const parsed = createFloorSchema.safeParse({
    projectId: formString(formData, "projectId"),
    name: formString(formData, "name"),
    level: formString(formData, "level"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Vui lòng kiểm tra lại thông tin tầng.",
      fieldErrors: fieldErrorsFrom(parsed.error),
      values: {
        name: formString(formData, "name"),
        level: formString(formData, "level"),
      },
    };
  }

  const { projectId, name, level } = parsed.data;
  const db = getDb();
  const [project] = await db
    .select({ id: projects.id, ownerId: projects.ownerId })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);

  if (!project) {
    return { status: "error", message: "Không tìm thấy dự án." };
  }

  const role = parseRole(session.user.role);
  if (!canEditProjectDrawing(role, session.user.id, project.ownerId)) {
    redirect("/khong-co-quyen");
  }

  const [created] = await db
    .insert(floors)
    .values({ projectId: project.id, name, level, data: EMPTY_FLOOR_DATA })
    .returning({ id: floors.id });

  revalidatePath(`/du-an/${project.id}`);
  redirect(`/du-an/${project.id}?floor=${created.id}`);
}

export type SaveFloorResult = {
  status: "success" | "error";
  message: string;
  version?: number;
};

/**
 * Lưu bản vẽ của một tầng kèm optimistic lock theo `floors.version`.
 * Quyền sửa bản vẽ: chỉ chủ dự án hoặc admin (áp dụng ngay từ Phần 1);
 * viewer và kỹ sư không sở hữu dự án đều bị chặn ở server.
 */
export async function saveFloorAction(input: unknown): Promise<SaveFloorResult> {
  const session = await requireSession();
  const parsed = saveFloorSchema.safeParse(input);

  if (!parsed.success) {
    return {
      status: "error",
      message: `Dữ liệu bản vẽ không hợp lệ: ${parsed.error.issues[0]?.message ?? "kiểm tra lại"}`,
    };
  }

  const { projectId, floorId, expectedVersion, data } = parsed.data;
  const db = getDb();

  const [project] = await db
    .select({ id: projects.id, ownerId: projects.ownerId })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);

  if (!project) {
    return { status: "error", message: "Không tìm thấy dự án." };
  }

  const role = parseRole(session.user.role);
  if (!canEditProjectDrawing(role, session.user.id, project.ownerId)) {
    return {
      status: "error",
      message: "Bạn không có quyền sửa bản vẽ của dự án này (chỉ chủ dự án hoặc admin).",
    };
  }

  const [updated] = await db
    .update(floors)
    .set({
      data,
      version: sql`${floors.version} + 1`,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(floors.id, floorId),
        eq(floors.projectId, project.id),
        eq(floors.version, expectedVersion),
      ),
    )
    .returning({ version: floors.version });

  if (!updated) {
    return {
      status: "error",
      message:
        "Bản vẽ đã được lưu bởi người khác (xung đột phiên bản). Hãy tải lại trang để lấy bản mới nhất rồi lưu tiếp.",
    };
  }

  return {
    status: "success",
    message: "Đã lưu bản vẽ.",
    version: updated.version,
  };
}
