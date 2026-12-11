import { describe, expect, it } from "vitest";
import {
  isLocked,
  LOCKOUT_DURATION_MS,
  MAX_FAILED_ATTEMPTS,
  nextFailure,
  normalizeLockout,
  remainingAttempts,
  retryAfterMinutes,
  type LockoutState,
} from "./lockout";

const NOW = new Date("2026-12-11T03:00:00.000Z");

function state(failedCount: number, lockedUntil: Date | null = null): LockoutState {
  return { failedCount, lockedUntil };
}

describe("khóa đăng nhập", () => {
  it("chưa khóa khi chưa đủ số lần sai", () => {
    expect(isLocked(state(0), NOW)).toBe(false);
    expect(isLocked(state(MAX_FAILED_ATTEMPTS - 1), NOW)).toBe(false);
  });

  it("khóa đúng ở lần sai thứ 5 và kéo dài 15 phút", () => {
    let current = state(0);
    for (let attempt = 1; attempt <= MAX_FAILED_ATTEMPTS; attempt += 1) {
      current = nextFailure(current, NOW);
    }

    expect(current.failedCount).toBe(MAX_FAILED_ATTEMPTS);
    expect(current.lockedUntil?.getTime()).toBe(NOW.getTime() + LOCKOUT_DURATION_MS);
    expect(isLocked(current, NOW)).toBe(true);
    expect(retryAfterMinutes(current, NOW)).toBe(15);
  });

  it("hết hạn khóa thì mở lại và đếm lại từ đầu", () => {
    const locked = state(MAX_FAILED_ATTEMPTS, new Date(NOW.getTime() - 1));
    expect(isLocked(locked, NOW)).toBe(false);

    const normalized = normalizeLockout(locked, NOW);
    expect(normalized).toEqual({ failedCount: 0, lockedUntil: null });

    const after = nextFailure(locked, NOW);
    expect(after.failedCount).toBe(1);
    expect(after.lockedUntil).toBeNull();
  });

  it("báo số lần thử còn lại chính xác", () => {
    expect(remainingAttempts(state(0))).toBe(MAX_FAILED_ATTEMPTS);
    expect(remainingAttempts(state(3))).toBe(2);
    expect(remainingAttempts(state(9))).toBe(0);
  });

  it("thời gian chờ làm tròn lên theo phút", () => {
    const lockedUntil = new Date(NOW.getTime() + 61_000);
    expect(retryAfterMinutes(state(5, lockedUntil), NOW)).toBe(2);
  });
});
