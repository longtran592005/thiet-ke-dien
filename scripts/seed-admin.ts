import "dotenv/config";
import { config } from "dotenv";
import { eq } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { getDb } from "../src/lib/db";
import { account, user } from "../src/lib/db/schema";

config({ path: ".env.local" });

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME?.trim() || "Quản trị viên";

  if (!email || !email.includes("@")) {
    throw new Error("Thiếu hoặc sai ADMIN_EMAIL trong .env.local");
  }
  if (!password || password.length < 8) {
    throw new Error("ADMIN_PASSWORD phải có ít nhất 8 ký tự.");
  }
  if (!/[A-Za-zÀ-ỹ]/.test(password) || !/\d/.test(password)) {
    throw new Error("ADMIN_PASSWORD cần có ít nhất 1 chữ cái và 1 chữ số.");
  }

  const db = getDb();
  const [existing] = await db.select().from(user).where(eq(user.email, email)).limit(1);

  if (existing) {
    if (existing.role !== "admin") {
      await db.update(user).set({ role: "admin", updatedAt: new Date() }).where(eq(user.id, existing.id));
      console.log(`✓ Đã nâng quyền admin cho tài khoản có sẵn: ${email}`);
    } else {
      console.log(`• Tài khoản admin đã tồn tại: ${email} (giữ nguyên mật khẩu hiện tại)`);
    }
    return;
  }

  const userId = crypto.randomUUID();
  const passwordHash = await hashPassword(password);

  await db.insert(user).values({
    id: userId,
    name,
    email,
    emailVerified: true,
    role: "admin",
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  try {
    await db.insert(account).values({
      id: crypto.randomUUID(),
      accountId: userId,
      providerId: "credential",
      userId,
      password: passwordHash,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  } catch (error) {
    // Bù trừ: không để lại user không có phương thức đăng nhập.
    await db.delete(user).where(eq(user.id, userId));
    throw error;
  }

  console.log(`✓ Đã tạo tài khoản admin: ${email}`);
}

main().catch((error) => {
  console.error("✗ Không thể tạo admin:", error instanceof Error ? error.message : error);
  process.exit(1);
});
