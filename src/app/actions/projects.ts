"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { projects } from "@/lib/db/schema";
import type { FormState } from "@/lib/forms";
import { canDeleteProject, parseRole } from "@/lib/rbac";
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

export async function renameProjectAction(
  _prevState: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireCapability("project:edit");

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
