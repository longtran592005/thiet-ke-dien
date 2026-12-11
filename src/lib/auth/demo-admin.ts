import { randomBytes, randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { getDb } from "@/lib/db";
import { account, user } from "@/lib/db/schema";

/**
 * Tài khoản admin demo cho môi trường học tập/trình diễn.
 *
 * Email này là định danh cố định công khai (không phải secret). Mật khẩu KHÔNG
 * bao giờ nằm trong code/git: mỗi lần đăng nhập demo, server sinh mật khẩu
 * ngẫu nhiên trong bộ nhớ, lưu bản băm vào DB rồi đăng nhập bằng chính mật
 * khẩu đó trong cùng request. Tính năng chỉ hoạt động khi
 * DEMO_ADMIN_ENABLED=1 — tuyệt đối không bật trên hệ thống có dữ liệu thật.
 */
export const DEMO_ADMIN_EMAIL = "demo-admin@thiet-ke-dien.local";
export const DEMO_ADMIN_NAME = "Quản trị viên demo";

export function isDemoLoginEnabled(env: Record<string, string | undefined>): boolean {
  const value = env.DEMO_ADMIN_ENABLED?.trim().toLowerCase();
  return value === "1" || value === "true" || value === "yes";
}

export function generateDemoPassword(): string {
  return randomBytes(24).toString("base64url");
}

/**
 * Đảm bảo tài khoản demo tồn tại với vai trò admin và trả mật khẩu tạm dùng
 * cho đúng lần đăng nhập này. Mật khẩu cũ (nếu có) bị thay bằng bản băm mới.
 */
export async function ensureDemoAdminCredential(): Promise<{
  email: string;
  password: string;
}> {
  const password = generateDemoPassword();
  const passwordHash = await hashPassword(password);
  const db = getDb();

  const [existing] = await db
    .select()
    .from(user)
    .where(eq(user.email, DEMO_ADMIN_EMAIL))
    .limit(1);

  if (existing) {
    if (existing.role !== "admin") {
      await db
        .update(user)
        .set({ role: "admin", updatedAt: new Date() })
        .where(eq(user.id, existing.id));
    }

    const [credential] = await db
      .select({ id: account.id })
      .from(account)
      .where(eq(account.userId, existing.id))
      .limit(1);

    if (credential) {
      await db
        .update(account)
        .set({ password: passwordHash, updatedAt: new Date() })
        .where(eq(account.id, credential.id));
    } else {
      await db.insert(account).values({
        id: randomUUID(),
        accountId: existing.id,
        providerId: "credential",
        userId: existing.id,
        password: passwordHash,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    }

    return { email: DEMO_ADMIN_EMAIL, password };
  }

  const userId = randomUUID();
  await db.insert(user).values({
    id: userId,
    name: DEMO_ADMIN_NAME,
    email: DEMO_ADMIN_EMAIL,
    emailVerified: true,
    role: "admin",
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  try {
    await db.insert(account).values({
      id: randomUUID(),
      accountId: userId,
      providerId: "credential",
      userId,
      password: passwordHash,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  } catch (error) {
    await db.delete(user).where(eq(user.id, userId));
    throw error;
  }

  return { email: DEMO_ADMIN_EMAIL, password };
}
