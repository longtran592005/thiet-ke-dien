/**
 * Quy tắc khóa đăng nhập sau nhiều lần sai — hàm thuần, có unit test.
 * Trạng thái thật được lưu trong bảng login_attempts (Postgres).
 */

export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 15 * 60 * 1000;

export type LockoutState = {
  failedCount: number;
  lockedUntil: Date | null;
};

/** Bỏ qua bộ đếm cũ nếu thời hạn khóa đã hết. */
export function normalizeLockout(state: LockoutState, now: Date): LockoutState {
  if (state.lockedUntil && state.lockedUntil.getTime() <= now.getTime()) {
    return { failedCount: 0, lockedUntil: null };
  }
  return state;
}

export function isLocked(state: LockoutState, now: Date): boolean {
  return state.lockedUntil !== null && state.lockedUntil.getTime() > now.getTime();
}

export function retryAfterMinutes(state: LockoutState, now: Date): number {
  if (!isLocked(state, now) || !state.lockedUntil) return 0;
  return Math.max(1, Math.ceil((state.lockedUntil.getTime() - now.getTime()) / 60_000));
}

export function remainingAttempts(state: LockoutState): number {
  return Math.max(0, MAX_FAILED_ATTEMPTS - state.failedCount);
}

/** Trạng thái sau một lần đăng nhập sai. */
export function nextFailure(state: LockoutState, now: Date): LockoutState {
  const base = normalizeLockout(state, now);
  const failedCount = base.failedCount + 1;
  return {
    failedCount,
    lockedUntil:
      failedCount >= MAX_FAILED_ATTEMPTS
        ? new Date(now.getTime() + LOCKOUT_DURATION_MS)
        : null,
  };
}
