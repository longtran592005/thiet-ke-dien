"use server";

import { and, count, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { hashPassword } from "better-auth/crypto";
import { getDb } from "@/lib/db";
import { account, invites, session as sessionTable, user } from "@/lib/db/schema";
import type { FormState } from "@/lib/forms";
import { unlockLoginForEmail } from "@/lib/auth/login-attempts";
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

const targetUserIdSchema = z.string().trim().min(1).max(128);

async function findTargetUser(userId: string) {
  const db = getDb();
  const [target] = await db
    .select({ id: user.id, email: user.email, role: user.role, disabledAt: user.disabledAt })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  return target ?? null;
}

/** Admin mở khoá đăng nhập: xoá bộ đếm sai theo email của người dùng. */
export async function unlockLoginAction(formData: FormData): Promise<void> {
  await requireCapability("user:manage");
  const parsed = targetUserIdSchema.safeParse(formString(formData, "userId"));
  if (parsed.success) {
    const target = await findTargetUser(parsed.data);
    if (target) {
      await unlockLoginForEmail(target.email);
    }
  }
  revalidatePath("/quan-tri");
  redirect("/quan-tri");
}

/**
 * Admin vô hiệu hoá/kích hoạt lại tài khoản.
 * Vô hiệu hoá sẽ thu hồi mọi phiên đăng nhập; không tự vô hiệu hoá mình và
 * không vô hiệu hoá quản trị viên cuối cùng.
 */
export async function setUserDisabledAction(formData: FormData): Promise<void> {
  const session = await requireCapability("user:manage");
  const parsed = targetUserIdSchema.safeParse(formString(formData, "userId"));
  const disable = formString(formData, "disabled") === "1";
  if (!parsed.success) {
    redirect("/quan-tri");
  }

  const target = await findTargetUser(parsed.data);
  if (!target || target.id === session.user.id) {
    redirect("/quan-tri");
  }

  const db = getDb();
  if (disable && parseRole(target.role) === "admin") {
    const [admins] = await db
      .select({ total: count() })
      .from(user)
      .where(sql`${user.role} = 'admin' AND ${user.disabledAt} IS NULL`);
    if ((admins?.total ?? 0) <= 1) {
      redirect("/quan-tri");
    }
  }

  await db
    .update(user)
    .set({ disabledAt: disable ? new Date() : null, updatedAt: new Date() })
    .where(eq(user.id, target.id));

  if (disable) {
    await db.delete(sessionTable).where(eq(sessionTable.userId, target.id));
  }

  revalidatePath("/quan-tri");
  redirect("/quan-tri");
}

const resetPasswordSchema = z.object({
  userId: targetUserIdSchema,
  newPassword: z
    .string()
    .min(8, "Mật khẩu tối thiếu 8 ký tự.")
    .max(128, "Mật khẩu tối đa 128 ký tự.")
    .refine((value) => /[A-Za-zÀ-ỹ]/.test(value) && /\d/.test(value), {
      message: "Mật khẩu cần có ít nhất 1 chữ cái và 1 chữ số.",
    }),
});

/** Admin đặt lại mật khẩu cho người dùng và thu hồi mọi phiên đăng nhập của họ. */
export async function resetUserPasswordAction(
  _prevState: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireCapability("user:manage");

  const parsed = resetPasswordSchema.safeParse({
    userId: formString(formData, "userId"),
    newPassword: formString(formData, "newPassword"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Mật khẩu mới chưa đạt yêu cầu.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  const target = await findTargetUser(parsed.data.userId);
  if (!target) {
    return { status: "error", message: "Không tìm thấy người dùng." };
  }

  const db = getDb();
  const [credential] = await db
    .select({ id: account.id })
    .from(account)
    .where(and(eq(account.userId, target.id), eq(account.providerId, "credential")))
    .limit(1);

  if (!credential) {
    return {
      status: "error",
      message: "Tài khoản này không có mật khẩu thông thường để đặt lại.",
    };
  }

  const passwordHash = await hashPassword(parsed.data.newPassword);
  await db
    .update(account)
    .set({ password: passwordHash, updatedAt: new Date() })
    .where(eq(account.id, credential.id));
  await db.delete(sessionTable).where(eq(sessionTable.userId, target.id));

  revalidatePath("/quan-tri");
  return {
    status: "success",
    message: "Đã đặt lại mật khẩu và thu hồi mọi phiên đăng nhập của người dùng.",
  };
}
