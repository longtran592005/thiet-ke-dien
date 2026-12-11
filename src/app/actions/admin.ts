"use server";

import { and, count, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { invites, user } from "@/lib/db/schema";
import type { FormState } from "@/lib/forms";
import { generateInviteCode } from "@/lib/invites/code";
import { deleteExpiredSignupTickets } from "@/lib/invites/service";
import { canChangeUserRole, parseRole, ROLE_LABELS } from "@/lib/rbac";
import { requireCapability } from "@/lib/session";
import {
  createInviteSchema,
  fieldErrorsFrom,
  formString,
  updateRoleSchema,
} from "@/lib/validation";

const inviteIdSchema = z.string().uuid("Mã mời không hợp lệ.");

export async function createInviteAction(
  _prevState: FormState,
  formData: FormData,
): Promise<FormState> {
  const session = await requireCapability("invite:manage");
  await deleteExpiredSignupTickets();

  const parsed = createInviteSchema.safeParse({
    role: formString(formData, "role"),
    note: formString(formData, "note"),
    maxUses: formString(formData, "maxUses"),
    expiresInDays: formString(formData, "expiresInDays"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Vui lòng kiểm tra lại thông tin mã mời.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  const { role, note, maxUses, expiresInDays } = parsed.data;
  const expiresAt =
    expiresInDays === ""
      ? null
      : new Date(Date.now() + Number(expiresInDays) * 24 * 60 * 60 * 1000);

  const db = getDb();
  let createdCode: string | null = null;
  let lastError: unknown = null;

  for (let attempt = 0; attempt < 3 && !createdCode; attempt += 1) {
    const code = generateInviteCode();
    try {
      await db.insert(invites).values({
        code,
        role,
        note: note || null,
        maxUses,
        expiresAt,
        createdBy: session.user.id,
      });
      createdCode = code;
    } catch (error) {
      lastError = error;
    }
  }

  if (!createdCode) {
    console.error("[admin] create invite failed", lastError);
    return {
      status: "error",
      message: "Không thể tạo mã mời. Vui lòng thử lại.",
    };
  }

  revalidatePath("/quan-tri");
  return {
    status: "success",
    message: `Đã tạo mã mời cho vai trò ${ROLE_LABELS[role]}.`,
    inviteCode: createdCode,
  };
}

export async function revokeInviteAction(formData: FormData): Promise<void> {
  await requireCapability("invite:manage");

  const parsed = inviteIdSchema.safeParse(formString(formData, "inviteId"));
  if (!parsed.success) {
    revalidatePath("/quan-tri");
    return;
  }

  const db = getDb();
  await db
    .delete(invites)
    .where(and(eq(invites.id, parsed.data), eq(invites.usedCount, 0)));

  revalidatePath("/quan-tri");
}

export async function updateUserRoleAction(
  _prevState: FormState,
  formData: FormData,
): Promise<FormState> {
  const session = await requireCapability("user:manage");
  const actorRole = parseRole(session.user.role);

  const parsed = updateRoleSchema.safeParse({
    userId: formString(formData, "userId"),
    role: formString(formData, "role"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Thông tin vai trò không hợp lệ.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  const { userId, role } = parsed.data;

  if (!canChangeUserRole(actorRole, session.user.id, userId)) {
    return {
      status: "error",
      message: "Bạn không thể tự đổi vai trò của mình.",
    };
  }

  const db = getDb();
  const [target] = await db
    .select({ id: user.id, role: user.role })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);

  if (!target) {
    return { status: "error", message: "Không tìm thấy người dùng." };
  }

  if (parseRole(target.role) === "admin" && role !== "admin") {
    const [admins] = await db
      .select({ total: count() })
      .from(user)
      .where(sql`${user.role} = 'admin'`);

    if ((admins?.total ?? 0) <= 1) {
      return {
        status: "error",
        message: "Không thể hạ quyền quản trị viên cuối cùng của hệ thống.",
      };
    }
  }

  await db
    .update(user)
    .set({ role, updatedAt: new Date() })
    .where(eq(user.id, userId));

  revalidatePath("/quan-tri");
  return {
    status: "success",
    message: `Đã đổi vai trò thành ${ROLE_LABELS[role]}.`,
  };
}
