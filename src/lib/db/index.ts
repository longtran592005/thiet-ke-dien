import { neon } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-http";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle as drizzlePostgres } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { isRemoteEnvironment, resolveDatabaseUrls } from "./env";
import * as schema from "./schema";

/**
 * Production (Neon): driver HTTP của Neon — phù hợp serverless, không giữ
 * connection. Local: Postgres thường qua postgres.js để chạy được migration
 * và kiểm thử end-to-end trên máy.
 *
 * Cả hai driver đều triển khai `PgDatabase`, nên dùng kiểu chung này để phần
 * còn lại của ứng dụng không phụ thuộc vào driver cụ thể.
 */
type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

function createLocalDb(url: string) {
  const client = postgres(url, {
    max: 1,
    prepare: false,
    idle_timeout: 20,
    connect_timeout: 10,
  });
  return drizzlePostgres(client, { schema });
}

function isLocalDatabase(url: string): boolean {
  return /(^|@)(localhost|127\.0\.0\.1|0\.0\.0\.0)(:|\/)/.test(url);
}

let cached: Database | null = null;

/**
 * Kết nối được tạo lười (lazy) để `next build` không cần DATABASE_URL.
 * Driver HTTP không hỗ trợ transaction tương tác — các luồng nhiều bước dùng
 * cơ chế bù trừ (compensation) thay vì transaction.
 */
export function getDb(): Database {
  if (cached) return cached;

  // Nhận cả DATABASE_URL chuẩn lẫn biến Neon integration (*_POSTGRES_URL).
  // Trên Vercel, giá trị localhost (import nhầm từ .env.local) bị bỏ qua.
  const { pooled, direct } = resolveDatabaseUrls(
    process.env,
    isRemoteEnvironment(process.env),
  );
  const url = pooled ?? direct;
  if (!url) {
    throw new Error(
      "Thiếu DATABASE_URL và biến Neon integration (*_POSTGRES_URL). " +
        "Đặt biến trong Vercel > Settings > Environment Variables (đúng phạm vi môi trường) " +
        "hoặc sao chép .env.example thành .env.local khi chạy local.",
    );
  }

  cached = isLocalDatabase(url)
    ? createLocalDb(url)
    : (drizzleNeon(neon(url), { schema }) as unknown as Database);

  return cached;
}
