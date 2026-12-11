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

function cleanOutput(text) {
  // drizzle-kit vẽ spinner bằng \r và ký tự braille; lọc các mảnh đó để
  // thông báo lỗi thật không bị nuốt mất trong log của Vercel.
  return text
    .split(/\r\n|\r|\n/)
    .filter((line) => !line.includes("applying migrations"))
    .filter((line) => !/^[\s⣾⣽⣻⢿⡿⣟⣯⣷⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏]+$/.test(line.trim()))
    .join("\n")
    .trim();
}

function runMigrate() {
  console.log("\n[build] Chạy migration database: node scripts/migrate.mjs");
  const result = spawnSync("node scripts/migrate.mjs", {
    shell: true,
    encoding: "utf8",
    maxBuffer: 20 * 1024 * 1024,
    env: process.env,
  });
  const output = cleanOutput(`${result.stdout ?? ""}\n${result.stderr ?? ""}`);
  if (output) console.log(output);
  if (result.status !== 0) {
    console.error('[build] Lỗi ở bước "Chạy migration database" — dừng build.');
    console.error(
      "[build] Gợi ý: kiểm tra DATABASE_URL_UNPOOLED ở đúng phạm vi môi trường " +
        "là chuỗi Direct connection thật của Neon (host không chứa 'xxx', " +
        "không dùng chuỗi Pooled '-pooler' cho migration).",
    );
    process.exit(result.status ?? 1);
  }
}

/**
 * Chuẩn hoá chuỗi kết nối trước khi đưa cho drizzle-kit (driver postgres.js):
 * Neon từ xa bắt buộc TLS nên bổ sung sslmode=require nếu thiếu, và loại bỏ
 * channel_binding (driver này không hỗ trợ, sẽ làm kết nối fail ngay).
 * Không bao giờ in giá trị chuỗi kết nối ra log.
 */
function prepareDatabaseUrl() {
  const raw = process.env.DATABASE_URL_UNPOOLED ?? "";
  let url;
  try {
    url = new URL(raw);
  } catch {
    console.error(
      "[build] DATABASE_URL_UNPOOLED không phải URL hợp lệ. Dán lại chuỗi " +
        "Direct connection từ Neon (bắt đầu bằng postgresql://). Dừng build.",
    );
    process.exit(1);
  }

  if (url.hostname.includes("xxx")) {
    console.error(
      "[build] DATABASE_URL_UNPOOLED vẫn là giá trị mẫu (host chứa 'xxx'). " +
        "Thay bằng chuỗi Direct connection thật của Neon ở đúng phạm vi " +
        "môi trường rồi Redeploy. Dừng build.",
    );
    process.exit(1);
  }

  const isLocal = ["localhost", "127.0.0.1", "::1"].includes(url.hostname);

  if (isLocal) {
    console.error(
      `[build] DATABASE_URL_UNPOOLED đang trỏ về máy local (${url.hostname}) — ` +
        "đây là giá trị từ .env.local trên máy phát triển được import sang Vercel. " +
        "Thay bằng chuỗi Direct connection của Neon ở đúng phạm vi môi trường " +
        "rồi Redeploy. Dừng build.",
    );
    process.exit(1);
  }

  const runtimeRaw = process.env.DATABASE_URL;
  if (runtimeRaw) {
    try {
      const runtimeHost = new URL(runtimeRaw).hostname;
      if (["localhost", "127.0.0.1", "::1"].includes(runtimeHost)) {
        console.error(
          "[build] DATABASE_URL cũng đang trỏ về máy local — thay cả hai chuỗi " +
            "DATABASE_URL (Pooled) và DATABASE_URL_UNPOOLED (Direct) bằng giá trị " +
            "Neon của môi trường này rồi Redeploy. Dừng build.",
        );
        process.exit(1);
      }
    } catch {
      // DATABASE_URL sai định dạng sẽ lộ ở bước seed/runtime; migration dùng UNPOOLED.
    }
  }

  if (!url.searchParams.has("sslmode")) {
    url.searchParams.set("sslmode", "require");
    console.log("[build] Đã bổ sung sslmode=require cho kết nối Neon từ xa.");
  }
  if (url.searchParams.has("channel_binding")) {
    url.searchParams.delete("channel_binding");
    console.log("[build] Đã loại bỏ channel_binding không tương thích với driver.");
  }
  process.env.DATABASE_URL_UNPOOLED = url.toString();
  console.log(
    `[build] Đích migration: host=${url.hostname} ` +
      `sslmode=${url.searchParams.get("sslmode") ?? "(không có)"} ` +
      `pooled=${url.hostname.includes("-pooler")}`,
  );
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

  prepareDatabaseUrl();
  runMigrate();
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
