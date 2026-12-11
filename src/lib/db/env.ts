/**
 * Chọn chuỗi kết nối database từ biến môi trường.
 *
 * Hỗ trợ hai cách đặt tên:
 * - Chuẩn của ứng dụng: `DATABASE_URL` (pooled) và `DATABASE_URL_UNPOOLED` (direct).
 * - Neon qua Vercel Marketplace: các biến có tiền tố theo tên project, ví dụ
 *   `THIET_KE_DIEN_POSTGRES_URL` (pooled) và
 *   `THIET_KE_DIEN_POSTGRES_URL_NON_POOLING` (direct), kèm biến thể `_NO_SSL`.
 *
 * Hàm thuần (nhận `env` làm tham số) để unit test được.
 */
export type ResolvedDatabaseUrls = {
  pooled?: string;
  direct?: string;
};

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

export function isLocalDatabaseUrl(value: string): boolean {
  try {
    return LOCAL_HOSTS.has(new URL(value).hostname);
  } catch {
    return false;
  }
}

function findBySuffix(
  env: Record<string, string | undefined>,
  suffix: string,
  remoteOnly: boolean,
): string | undefined {
  const value = Object.keys(env)
    .filter((key) => key.endsWith(suffix))
    .sort()
    .map((key) => env[key])
    .find((candidate) => candidate && (!remoteOnly || !isLocalDatabaseUrl(candidate)));
  return value;
}

export function resolveDatabaseUrls(
  env: Record<string, string | undefined>,
  remoteOnly = false,
): ResolvedDatabaseUrls {
  const pick = (value: string | undefined): string | undefined =>
    value && (!remoteOnly || !isLocalDatabaseUrl(value)) ? value : undefined;

  const pooled =
    pick(env.DATABASE_URL) ??
    findBySuffix(env, "_POSTGRES_URL", remoteOnly) ??
    findBySuffix(env, "_POSTGRES_URL_NO_SSL", remoteOnly);

  const direct =
    pick(env.DATABASE_URL_UNPOOLED) ??
    findBySuffix(env, "_POSTGRES_URL_NON_POOLING", remoteOnly) ??
    findBySuffix(env, "_POSTGRES_URL_NON_POOLING_NO_SSL", remoteOnly);

  return { pooled, direct };
}

/** True khi đang chạy trên Vercel (build hoặc runtime) — khi đó bỏ qua giá trị localhost import nhầm. */
export function isRemoteEnvironment(env: Record<string, string | undefined>): boolean {
  return Boolean(env.VERCEL || env.VERCEL_ENV);
}
