import "dotenv/config";
import { config } from "dotenv";
import { eq, sql } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { getDb } from "../src/lib/db";
import { account, user } from "../src/lib/db/schema";

config({ path: ".env.local" });

/**
 * Tạo tài khoản quản trị đầu tiên — CHỈ khi hệ thống chưa có admin nào.
 * Chạy trong build production của Vercel: nếu đã có admin thì bỏ qua hoàn toàn,
 * không đụng vào mật khẩu hiện tại và không bao giờ in mật khẩu ra log.
 */
async function main() {
  const db = getDb();

  const [adminCountRow] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(user)
    .where(eq(user.role, "admin"));

  if ((adminCountRow?.total ?? 0) > 0) {
    console.log("• Đã có tài khoản quản trị — bỏ qua bước tạo admin mặc định.");
    return;
  }

  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME?.trim() || "Quản trị viên";

  if (!email || !email.includes("@")) {
    throw new Error(
      "Chưa có quản trị viên nào và thiếu ADMIN_EMAIL. Thêm ADMIN_EMAIL/ADMIN_PASSWORD vào biến môi trường rồi build lại.",
    );
  }
  if (!password || password.length < 8) {
    throw new Error("ADMIN_PASSWORD phải có ít nhất 8 ký tự.");
  }
  if (!/[A-Za-zÀ-ỹ]/.test(password) || !/\d/.test(password)) {
    throw new Error("ADMIN_PASSWORD cần có ít nhất 1 chữ cái và 1 chữ số.");
  }

  const [existing] = await db.select().from(user).where(eq(user.email, email)).limit(1);

  if (existing) {
    // Tài khoản đã tồn tại (vd. đăng ký qua mã mời trước khi có admin):
    // chỉ nâng vai trò, tuyệt đối không đổi mật khẩu.
    await db
      .update(user)
      .set({ role: "admin", updatedAt: new Date() })
      .where(eq(user.id, existing.id));
    console.log("✓ Đã nâng tài khoản sẵn có thành quản trị viên đầu tiên.");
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

  console.log("✓ Đã tạo tài khoản quản trị đầu tiên.");
}

main().catch((error) => {
  console.error("✗ Không thể tạo quản trị viên:", error instanceof Error ? error.message : error);
  process.exit(1);
});
