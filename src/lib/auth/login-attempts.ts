import { and, eq, inArray, lt, lte, or, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { loginAttempts, user } from "@/lib/db/schema";
import {
  delayRemainingSeconds,
  emailDelayMs,
  isLocked,
  LOCKOUT_DURATION_MS,
  MAX_FAILED_ATTEMPTS,
  MAX_FAILED_PER_IP,
  normalizeLockout,
  retryAfterMinutes,
  type LockoutState,
} from "@/lib/auth/lockout";

export type LockoutInfo = {
  locked: boolean;
  retryAfterMinutes: number;
  remainingAttempts: number;
  /** Giây phải chờ do làm chậm dần theo email (0 = không phải chờ). */
  delaySeconds: number;
  /** IP hiện tại đang bị chặn bởi giới hạn tổng theo IP. */
  ipBlocked: boolean;
};

/** Giá trị ip của hàng tổng hợp theo email; email của hàng tổng hợp theo IP. */
const EMAIL_AGG_IP = "*";
const IP_AGG_EMAIL = "*";

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function ipKeyOf(ip: string | null): string {
  return ip?.trim() || "";
}

function toState(row: { failedCount: number; lockedUntil: Date | null } | undefined): LockoutState {
  return row
    ? { failedCount: row.failedCount, lockedUntil: row.lockedUntil }
    : { failedCount: 0, lockedUntil: null };
}

export async function getLockoutInfo(
  email: string,
  ip: string | null,
  now = new Date(),
): Promise<LockoutInfo> {
  const db = getDb();
  const normalizedEmail = normalizeEmail(email);
  const ipKey = ipKeyOf(ip);

  const rows = await db
    .select()
    .from(loginAttempts)
    .where(
      or(
        and(eq(loginAttempts.email, normalizedEmail), inArray(loginAttempts.ip, [ipKey, EMAIL_AGG_IP])),
        and(eq(loginAttempts.email, IP_AGG_EMAIL), eq(loginAttempts.ip, ipKey)),
      ),
    );

  const pairState = normalizeLockout(
    toState(rows.find((r) => r.email === normalizedEmail && r.ip === ipKey)),
    now,
  );
  const emailAggState = normalizeLockout(
    toState(rows.find((r) => r.email === normalizedEmail && r.ip === EMAIL_AGG_IP)),
    now,
  );
  const ipAggState = normalizeLockout(
    toState(rows.find((r) => r.email === IP_AGG_EMAIL && r.ip === ipKey)),
    now,
  );

  const ipBlocked = isLocked(ipAggState, now);
  const locked = isLocked(pairState, now) || ipBlocked;

  return {
    locked,
    retryAfterMinutes: Math.max(
      retryAfterMinutes(pairState, now),
      retryAfterMinutes(ipAggState, now),
    ),
    remainingAttempts: Math.max(0, MAX_FAILED_ATTEMPTS - pairState.failedCount),
    delaySeconds: locked ? 0 : delayRemainingSeconds(emailAggState, now),
    ipBlocked,
  };
}

type BucketKind = "pair" | "email" | "ip";

async function resetStaleIfNeeded(
  bucketEmail: string,
  bucketIp: string,
  now: Date,
): Promise<void> {
  const db = getDb();
  const staleBefore = new Date(now.getTime() - LOCKOUT_DURATION_MS);
  await db
    .update(loginAttempts)
    .set({ failedCount: 0, lockedUntil: null })
    .where(
      and(
        eq(loginAttempts.email, bucketEmail),
        eq(loginAttempts.ip, bucketIp),
        or(
          lt(loginAttempts.lastFailedAt, staleBefore),
          lte(loginAttempts.lockedUntil, now),
        ),
      ),
    );
}

function lockedUntilExpression(kind: BucketKind, now: Date) {
  const fc = loginAttempts.failedCount;
  if (kind === "email") {
    // Làm chậm dần: 3 lần→30s, 4→60s, 5→120s, 6→240s, 7→480s, ≥8→900s.
    return sql`case
      when ${fc} + 1 >= 8 then ${new Date(now.getTime() + emailDelayMs(8)).toISOString()}::timestamptz
      when ${fc} + 1 = 7 then ${new Date(now.getTime() + emailDelayMs(7)).toISOString()}::timestamptz
      when ${fc} + 1 = 6 then ${new Date(now.getTime() + emailDelayMs(6)).toISOString()}::timestamptz
      when ${fc} + 1 = 5 then ${new Date(now.getTime() + emailDelayMs(5)).toISOString()}::timestamptz
      when ${fc} + 1 = 4 then ${new Date(now.getTime() + emailDelayMs(4)).toISOString()}::timestamptz
      when ${fc} + 1 = 3 then ${new Date(now.getTime() + emailDelayMs(3)).toISOString()}::timestamptz
      else ${loginAttempts.lockedUntil}
    end`;
  }
  const threshold = kind === "pair" ? MAX_FAILED_ATTEMPTS : MAX_FAILED_PER_IP;
  return sql`case
    when ${fc} + 1 >= ${threshold}
    then ${new Date(now.getTime() + LOCKOUT_DURATION_MS).toISOString()}::timestamptz
    else ${loginAttempts.lockedUntil}
  end`;
}

async function recordBucketFailure(
  bucketEmail: string,
  bucketIp: string,
  kind: BucketKind,
  ip: string | null,
  now: Date,
): Promise<LockoutState> {
  const db = getDb();
  await resetStaleIfNeeded(bucketEmail, bucketIp, now);

  const [row] = await db
    .insert(loginAttempts)
    .values({
      email: bucketEmail,
      ip: bucketIp,
      failedCount: 1,
      firstFailedAt: now,
      lastFailedAt: now,
      lastIp: ip,
      lockedUntil: null,
    })
    .onConflictDoUpdate({
      target: [loginAttempts.email, loginAttempts.ip],
      set: {
        failedCount: sql`${loginAttempts.failedCount} + 1`,
        lastFailedAt: now,
        lastIp: ip,
        lockedUntil: lockedUntilExpression(kind, now),
      },
    })
    .returning();

  return toState(row);
}

/**
 * Ghi nhận một lần đăng nhập sai vào cả ba bộ đếm: cặp (email, IP) → khoá 15
 * phút sau 5 lần; tổng theo email → làm chậm dần; tổng theo IP → chặn IP sau
 * 20 lần. Bộ đếm nằm trong Postgres nên dùng chung giữa các instance.
 */
export async function recordLoginFailure(
  email: string,
  ip: string | null,
  now = new Date(),
): Promise<LockoutInfo> {
  const normalizedEmail = normalizeEmail(email);
  const ipKey = ipKeyOf(ip);

  const pairState = await recordBucketFailure(normalizedEmail, ipKey, "pair", ip, now);
  const emailAggState = await recordBucketFailure(normalizedEmail, EMAIL_AGG_IP, "email", ip, now);
  const ipAggState = await recordBucketFailure(IP_AGG_EMAIL, ipKey, "ip", ip, now);

  const ipBlocked = isLocked(ipAggState, now);
  const locked = isLocked(pairState, now) || ipBlocked;

  return {
    locked,
    retryAfterMinutes: Math.max(
      retryAfterMinutes(pairState, now),
      retryAfterMinutes(ipAggState, now),
    ),
    remainingAttempts: Math.max(0, MAX_FAILED_ATTEMPTS - pairState.failedCount),
    delaySeconds: locked ? 0 : delayRemainingSeconds(emailAggState, now),
    ipBlocked,
  };
}

export async function clearLoginFailures(email: string, ip?: string | null): Promise<void> {
  const db = getDb();
  const normalizedEmail = normalizeEmail(email);
  if (ip === undefined) {
    await db.delete(loginAttempts).where(eq(loginAttempts.email, normalizedEmail));
    return;
  }
  await db
    .delete(loginAttempts)
    .where(
      and(
        eq(loginAttempts.email, normalizedEmail),
        inArray(loginAttempts.ip, [ipKeyOf(ip), EMAIL_AGG_IP]),
      ),
    );
}

/** Quản trị viên mở khoá: xoá mọi bộ đếm của email này (giữ bộ đếm tổng theo IP). */
export async function unlockLoginForEmail(email: string): Promise<void> {
  const db = getDb();
  await db
    .delete(loginAttempts)
    .where(eq(loginAttempts.email, normalizeEmail(email)));
}

export async function isAccountDisabled(email: string): Promise<boolean> {
  const db = getDb();
  const [row] = await db
    .select({ disabledAt: user.disabledAt })
    .from(user)
    .where(eq(user.email, normalizeEmail(email)))
    .limit(1);
  return Boolean(row?.disabledAt);
}

/** IP từ proxy của Vercel; chỉ dùng cho nhật ký và phân nhóm khoá, không phải yếu tố tin cậy duy nhất. */
export function getClientIp(headersList: Headers): string | null {
  const forwarded = headersList.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return headersList.get("x-real-ip");
}
