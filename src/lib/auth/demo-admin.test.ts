import { describe, expect, it } from "vitest";
import {
  DEMO_ADMIN_EMAIL,
  generateDemoPassword,
  isDemoLoginEnabled,
} from "./demo-admin";

describe("cổng đăng nhập admin demo", () => {
  it("chỉ bật khi DEMO_ADMIN_ENABLED đúng 1/true/yes", () => {
    expect(isDemoLoginEnabled({ DEMO_ADMIN_ENABLED: "1" })).toBe(true);
    expect(isDemoLoginEnabled({ DEMO_ADMIN_ENABLED: "true" })).toBe(true);
    expect(isDemoLoginEnabled({ DEMO_ADMIN_ENABLED: " YES " })).toBe(true);
    expect(isDemoLoginEnabled({ DEMO_ADMIN_ENABLED: "0" })).toBe(false);
    expect(isDemoLoginEnabled({ DEMO_ADMIN_ENABLED: "" })).toBe(false);
    expect(isDemoLoginEnabled({})).toBe(false);
    expect(isDemoLoginEnabled({ DEMO_ADMIN_ENABLED: undefined })).toBe(false);
  });

  it("email demo là định danh riêng, không trùng tài khoản seed", () => {
    expect(DEMO_ADMIN_EMAIL).toBe("demo-admin@thiet-ke-dien.local");
    expect(DEMO_ADMIN_EMAIL).not.toContain("admin@congty");
  });

  it("mật khẩu demo sinh ngẫu nhiên đủ dài và không trùng nhau", () => {
    const first = generateDemoPassword();
    const second = generateDemoPassword();
    expect(first.length).toBeGreaterThanOrEqual(24);
    expect(first).not.toBe(second);
    expect(first).toMatch(/^[A-Za-z0-9_-]+$/);
  });
});
