"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { floors, projects, user } from "@/lib/db/schema";
import type { FormState } from "@/lib/forms";
import { canDeleteProject, canModifyProject, parseRole } from "@/lib/rbac";
import { SAMPLE_PROJECTS, type SampleKind } from "@/lib/floorplan/templates";
import { requireCapability, requireSession } from "@/lib/session";
import {
  createProjectSchema,
  fieldErrorsFrom,
  formString,
  projectNameSchema,
} from "@/lib/validation";

const projectIdSchema = z.string().uuid("Dự án không hợp lệ.");

export async function createProjectAction(
  _prevState: FormState,
  formData: FormData,
): Promise<FormState> {
  const session = await requireCapability("project:create");

  const raw = {
    name: formString(formData, "name"),
    category: formString(formData, "category"),
    description: formString(formData, "description"),
  };
  const parsed = createProjectSchema.safeParse(raw);

  if (!parsed.success) {
    return {
      status: "error",
      message: "Vui lòng kiểm tra lại thông tin dự án.",
      fieldErrors: fieldErrorsFrom(parsed.error),
      values: raw,
    };
  }

  const db = getDb();
  const [created] = await db
    .insert(projects)
    .values({
      name: parsed.data.name,
      category: parsed.data.category,
      description: parsed.data.description || null,
      ownerId: session.user.id,
    })
    .returning({ id: projects.id });

  revalidatePath("/du-an");
  redirect(`/du-an/${created.id}`);
}

/** Tạo dự án mẫu dựng sẵn (căn hộ/văn phòng/xưởng) thuộc về người dùng hiện tại. */
export async function createSampleProjectAction(formData: FormData): Promise<void> {
  const session = await requireCapability("project:create");
  const kind = formString(formData, "kind") as SampleKind;
  const sample = SAMPLE_PROJECTS.find((item) => item.kind === kind);
  if (!sample) {
    redirect("/du-an");
  }

  const db = getDb();
  const [created] = await db
    .insert(projects)
    .values({
      name: sample.name,
      description: sample.description,
      category: sample.category,
      ownerId: session.user.id,
    })
    .returning({ id: projects.id });

  await db.insert(floors).values({
    projectId: created.id,
    name: "Tầng 1",
    level: 1,
    data: sample.build(),
  });

  revalidatePath("/du-an");
  redirect(`/du-an/${created.id}`);
}

export async function renameProjectAction(
  _prevState: FormState,
  formData: FormData,
): Promise<FormState> {
  const session = await requireCapability("project:edit");

  const idParsed = projectIdSchema.safeParse(formString(formData, "projectId"));
  const rawName = formString(formData, "name");
  const nameParsed = projectNameSchema.safeParse(rawName);

  if (!idParsed.success) {
    return { status: "error", message: "Dự án không hợp lệ." };
  }
  if (!nameParsed.success) {
    return {
      status: "error",
      message: "Tên dự án không hợp lệ.",
      fieldErrors: { name: nameParsed.error.issues[0]?.message ?? "Tên không hợp lệ." },
      values: { name: rawName },
    };
  }

  const db = getDb();
  const [project] = await db
    .select({ id: projects.id, ownerId: projects.ownerId })
    .from(projects)
    .where(eq(projects.id, idParsed.data))
    .limit(1);

  if (!project) {
    return { status: "error", message: "Không tìm thấy dự án." };
  }

  // Chỉ chủ dự án hoặc admin được sửa (kiểm tra ở server, không tin UI).
  if (!canModifyProject(parseRole(session.user.role), session.user.id, project.ownerId)) {
    redirect("/khong-co-quyen");
  }

  const updated = await db
    .update(projects)
    .set({ name: nameParsed.data, updatedAt: new Date() })
    .where(eq(projects.id, idParsed.data))
    .returning({ id: projects.id });

  if (updated.length === 0) {
    return { status: "error", message: "Không tìm thấy dự án." };
  }

  revalidatePath("/du-an");
  revalidatePath(`/du-an/${idParsed.data}`);
  return { status: "success", message: "Đã đổi tên dự án." };
}

export async function deleteProjectAction(formData: FormData): Promise<void> {
  const session = await requireSession();
  const role = parseRole(session.user.role);

  const idParsed = projectIdSchema.safeParse(formString(formData, "projectId"));
  if (!idParsed.success) {
    redirect("/du-an");
  }

  const db = getDb();
  const [project] = await db
    .select({ id: projects.id, ownerId: projects.ownerId })
    .from(projects)
    .where(eq(projects.id, idParsed.data))
    .limit(1);

  if (!project) {
    redirect("/du-an");
  }

  if (!canDeleteProject(role, session.user.id, project.ownerId)) {
    redirect("/khong-co-quyen");
  }

  await db.delete(projects).where(eq(projects.id, project.id));
  revalidatePath("/du-an");
  redirect("/du-an");
}

const userIdSchema = z.string().trim().min(1).max(128);

/** Admin chuyển quyền chủ dự án cho người dùng khác (đang hoạt động). */
export async function transferProjectOwnerAction(formData: FormData): Promise<void> {
  await requireCapability("user:manage");

  const idParsed = projectIdSchema.safeParse(formString(formData, "projectId"));
  const ownerParsed = userIdSchema.safeParse(formString(formData, "newOwnerId"));
  if (!idParsed.success || !ownerParsed.success) {
    redirect("/du-an");
  }

  const db = getDb();
  const [target] = await db
    .select({ id: user.id, disabledAt: user.disabledAt })
    .from(user)
    .where(eq(user.id, ownerParsed.data))
    .limit(1);

  if (!target || target.disabledAt) {
    redirect(`/du-an/${idParsed.data}`);
  }

  await db
    .update(projects)
    .set({ ownerId: target.id, updatedAt: new Date() })
    .where(eq(projects.id, idParsed.data));

  revalidatePath("/du-an");
  revalidatePath(`/du-an/${idParsed.data}`);
  redirect(`/du-an/${idParsed.data}`);
}

/**
 * Nhân bản dự án (kèm toàn bộ tầng và bản vẽ) thành dự án mới của người thực hiện.
 * Kỹ sư nhân bản được dự án của đồng nghiệp; viewer không.
 */
export async function duplicateProjectAction(formData: FormData): Promise<void> {
  const session = await requireCapability("project:create");

  const idParsed = projectIdSchema.safeParse(formString(formData, "projectId"));
  if (!idParsed.success) {
    redirect("/du-an");
  }

  const db = getDb();
  const [source] = await db
    .select({
      id: projects.id,
      name: projects.name,
      description: projects.description,
      category: projects.category,
    })
    .from(projects)
    .where(eq(projects.id, idParsed.data))
    .limit(1);

  if (!source) {
    redirect("/du-an");
  }

  const copyName = `${source.name} (bản sao)`.slice(0, 120);
  const [created] = await db
    .insert(projects)
    .values({
      name: copyName,
      description: source.description,
      category: source.category,
      ownerId: session.user.id,
    })
    .returning({ id: projects.id });

  const sourceFloors = await db
    .select({ name: floors.name, level: floors.level, data: floors.data })
    .from(floors)
    .where(eq(floors.projectId, source.id));

  for (const floor of sourceFloors) {
    await db.insert(floors).values({
      projectId: created.id,
      name: floor.name,
      level: floor.level,
      data: structuredClone(floor.data),
    });
  }

  revalidatePath("/du-an");
  redirect(`/du-an/${created.id}`);
}

