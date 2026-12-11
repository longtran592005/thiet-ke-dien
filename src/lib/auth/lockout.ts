/**
 * Quy tắc khóa đăng nhập sau nhiều lần sai — hàm thuần, có unit test.
 * Trạng thái thật được lưu trong bảng login_attempts (Postgres).
 */

export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 15 * 60 * 1000;
/** Giới hạn tổng số lần sai từ một IP (mọi email) trước khi chặn IP đó. */
export const MAX_FAILED_PER_IP = 20;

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

/**
 * Độ trễ bắt buộc trước lần thử tiếp theo theo tổng số lần sai của email
 * (mọi IP): tăng dần sau lần sai thứ 3, tối đa bằng thời gian khoá.
 */
export function emailDelayMs(failedCount: number): number {
  if (failedCount < 3) return 0;
  const grown = 30_000 * 2 ** (failedCount - 3);
  return Math.min(grown, LOCKOUT_DURATION_MS);
}

/** Số giây còn phải chờ theo hàng tổng hợp email (lockedUntil đóng vai trò delayUntil). */
export function delayRemainingSeconds(state: LockoutState, now: Date): number {
  if (!state.lockedUntil) return 0;
  const ms = state.lockedUntil.getTime() - now.getTime();
  return ms > 0 ? Math.ceil(ms / 1000) : 0;
}
