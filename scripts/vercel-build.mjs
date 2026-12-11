import { spawnSync } from "node:child_process";

/**
 * Lệnh build trên Vercel (`npm run build`).
 *
 * - production: chạy migration (DATABASE_URL_UNPOOLED) -> tạo admin đầu tiên
 *   nếu hệ thống chưa có admin nào -> `next build`. Lỗi ở bất kỳ bước nào
 *   cũng dừng build ngay, không deploy bản lỗi.
 * - preview: chỉ migrate/seed khi ALLOW_PREVIEW_MIGRATE=1 (Preview có database
 *   riêng đã được khai báo ở phạm vi Preview). Mặc định bỏ qua hoàn toàn để
 *   Preview không bao giờ chạm vào database production.
 * - local/CI (không có VERCEL_ENV): chỉ `next build` như trước.
 *
 * Script chỉ in tên bước, không bao giờ in giá trị biến môi trường/secret.
 */
function run(command, label) {
  console.log(`\n[build] ${label}: ${command}`);
  const result = spawnSync(command, {
    shell: true,
    stdio: "inherit",
    env: process.env,
  });
  if (result.status !== 0) {
    console.error(`[build] Lỗi ở bước "${label}" — dừng build.`);
    process.exit(result.status ?? 1);
  }
}

const vercelEnv = process.env.VERCEL_ENV ?? "";
const isProduction = vercelEnv === "production";
const previewMayMigrate =
  vercelEnv === "preview" && process.env.ALLOW_PREVIEW_MIGRATE === "1";

if (isProduction || previewMayMigrate) {
  if (!process.env.DATABASE_URL_UNPOOLED) {
    console.error(
      "[build] Thiếu DATABASE_URL_UNPOOLED cho môi trường này. " +
        "Thêm biến (chuỗi Direct connection của Neon) ở Vercel > Settings > " +
        "Environment Variables với đúng phạm vi môi trường, rồi Redeploy. " +
        "Build dừng tại đây, chưa chạy migration.",
    );
    process.exit(1);
  }

  run("npx drizzle-kit migrate", "Chạy migration database");
  run(
    "npx tsx scripts/seed-admin.ts",
    "Tạo quản trị viên đầu tiên nếu chưa có admin nào",
  );
} else if (vercelEnv === "preview") {
  console.log(
    "[build] Preview: bỏ qua migration và tạo admin " +
      "(chỉ chạy khi ALLOW_PREVIEW_MIGRATE=1 với database Preview riêng).",
  );
}

run("npx next build", "Build ứng dụng Next.js");
