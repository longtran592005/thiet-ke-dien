import { and, eq, lt, lte, or, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { loginAttempts } from "@/lib/db/schema";
import {
  isLocked,
  LOCKOUT_DURATION_MS,
  MAX_FAILED_ATTEMPTS,
  normalizeLockout,
  retryAfterMinutes,
  type LockoutState,
} from "@/lib/auth/lockout";

export type LockoutInfo = {
  locked: boolean;
  retryAfterMinutes: number;
  remainingAttempts: number;
};

export async function getLockoutInfo(email: string, now = new Date()): Promise<LockoutInfo> {
  const db = getDb();
  const [row] = await db
    .select()
    .from(loginAttempts)
    .where(eq(loginAttempts.email, email.trim().toLowerCase()))
    .limit(1);

  if (!row) {
    return { locked: false, retryAfterMinutes: 0, remainingAttempts: MAX_FAILED_ATTEMPTS };
  }

  const state: LockoutState = normalizeLockout(
    { failedCount: row.failedCount, lockedUntil: row.lockedUntil },
    now,
  );

  return {
    locked: isLocked(state, now),
    retryAfterMinutes: retryAfterMinutes(state, now),
    remainingAttempts: Math.max(0, MAX_FAILED_ATTEMPTS - state.failedCount),
  };
}

/**
 * Ghi nhận một lần đăng nhập sai. Bộ đếm cũ được đặt lại nếu lần sai trước đó
 * đã quá lâu hoặc thời hạn khóa đã hết. Bộ đếm nằm trong Postgres nên nhiều
 * instance serverless vẫn dùng chung.
 */
export async function recordLoginFailure(
  email: string,
  ip: string | null,
  now = new Date(),
): Promise<LockoutInfo> {
  const db = getDb();
  const normalizedEmail = email.trim().toLowerCase();
  const staleBefore = new Date(now.getTime() - LOCKOUT_DURATION_MS);

  await db
    .update(loginAttempts)
    .set({ failedCount: 0, lockedUntil: null })
    .where(
      and(
        eq(loginAttempts.email, normalizedEmail),
        or(
          lt(loginAttempts.lastFailedAt, staleBefore),
          lte(loginAttempts.lockedUntil, now),
        ),
      ),
    );

  const lockedUntil = new Date(now.getTime() + LOCKOUT_DURATION_MS);
  const [row] = await db
    .insert(loginAttempts)
    .values({
      email: normalizedEmail,
      failedCount: 1,
      firstFailedAt: now,
      lastFailedAt: now,
      lastIp: ip,
      lockedUntil: null,
    })
    .onConflictDoUpdate({
      target: loginAttempts.email,
      set: {
        failedCount: sql`${loginAttempts.failedCount} + 1`,
        lastFailedAt: now,
        lastIp: ip,
        // Chuỗi ISO + ép kiểu để tránh lỗi serialize Date trong fragment SQL thô.
        lockedUntil: sql`case
          when ${loginAttempts.failedCount} + 1 >= ${MAX_FAILED_ATTEMPTS}
          then ${lockedUntil.toISOString()}::timestamptz
          else ${loginAttempts.lockedUntil}
        end`,
      },
    })
    .returning();

  const state: LockoutState = {
    failedCount: row.failedCount,
    lockedUntil: row.lockedUntil,
  };

  return {
    locked: isLocked(state, now),
    retryAfterMinutes: retryAfterMinutes(state, now),
    remainingAttempts: Math.max(0, MAX_FAILED_ATTEMPTS - state.failedCount),
  };
}

export async function clearLoginFailures(email: string): Promise<void> {
  const db = getDb();
  await db
    .delete(loginAttempts)
    .where(eq(loginAttempts.email, email.trim().toLowerCase()));
}

/** IP từ proxy của Vercel; chỉ dùng cho nhật ký, không phải yếu tố bảo mật. */
export function getClientIp(headersList: Headers): string | null {
  const forwarded = headersList.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return headersList.get("x-real-ip");
}
