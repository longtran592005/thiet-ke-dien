import "dotenv/config";
import { config } from "dotenv";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

config({ path: ".env.local" });

/**
 * Áp dụng migration cho build Vercel bằng drizzle migrator trực tiếp.
 * Lý do không dùng `drizzle-kit migrate` ở đây: khi kết nối fail, kit chỉ hiện
 * spinner rồi thoát 1 mà không in lỗi gốc — không chẩn đoán được trên Vercel.
 * Script này in message/code của lỗi kết nối (không bao giờ in URL/mật khẩu).
 */
function envBySuffix(suffix) {
  const key = Object.keys(process.env)
    .filter((name) => name.endsWith(suffix) && process.env[name])
    .sort()[0];
  return key ? process.env[key] : undefined;
}

const url =
  process.env.DATABASE_URL_UNPOOLED ||
  envBySuffix("_POSTGRES_URL_NON_POOLING") ||
  envBySuffix("_POSTGRES_URL_NON_POOLING_NO_SSL") ||
  process.env.DATABASE_URL ||
  envBySuffix("_POSTGRES_URL") ||
  envBySuffix("_POSTGRES_URL_NO_SSL");

if (!url) {
  console.error("[migrate] Thiếu DATABASE_URL_UNPOOLED (và DATABASE_URL dự phòng).");
  process.exit(1);
}

let hostname = "";
try {
  hostname = new URL(url).hostname;
} catch {
  console.error("[migrate] DATABASE_URL_UNPOOLED không phải URL hợp lệ.");
  process.exit(1);
}

const isLocal = ["localhost", "127.0.0.1", "::1"].includes(hostname);
const client = postgres(url, {
  max: 1,
  prepare: false,
  idle_timeout: 5,
  connect_timeout: 15,
  onnotice: () => undefined,
  ...(isLocal ? {} : { ssl: "require" }),
});

try {
  const db = drizzle(client, { schema: {} });
  await migrate(db, { migrationsFolder: "./drizzle" });
  console.log("[migrate] Áp dụng migration thành công.");
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
  const cause = error instanceof Error ? error.cause : undefined;
  const causeMessage = cause instanceof Error ? cause.message : "";
  const causeCode =
    cause && typeof cause === "object" && "code" in cause ? String(cause.code) : "";
  console.error(
    `[migrate] Thất bại${code ? ` (code=${code})` : ""}: ${message}` +
      (causeMessage ? ` | nguyên nhân gốc${causeCode ? ` (code=${causeCode})` : ""}: ${causeMessage}` : ""),
  );
  process.exit(1);
} finally {
  await client.end({ timeout: 2 }).catch(() => undefined);
}
