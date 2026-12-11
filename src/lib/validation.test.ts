import { describe, expect, it } from "vitest";
import {
  createInviteSchema,
  createProjectSchema,
  registerSchema,
  safeRedirectPath,
} from "./validation";

describe("safeRedirectPath", () => {
  it("giữ đường dẫn nội bộ", () => {
    expect(safeRedirectPath("/du-an")).toBe("/du-an");
    expect(safeRedirectPath("/du-an/abc?tab=mat-bang")).toBe("/du-an/abc?tab=mat-bang");
  });

  it("chặn chuyển hướng ra ngoài", () => {
    expect(safeRedirectPath("https://evil.example")).toBe("/du-an");
    expect(safeRedirectPath("//evil.example")).toBe("/du-an");
    expect(safeRedirectPath("/\\evil.example")).toBe("/du-an");
    expect(safeRedirectPath("javascript:alert(1)")).toBe("/du-an");
    expect(safeRedirectPath(null)).toBe("/du-an");
    expect(safeRedirectPath(undefined)).toBe("/du-an");
  });

  it("không quay lại trang đăng nhập sau khi đăng nhập", () => {
    expect(safeRedirectPath("/dang-nhap")).toBe("/du-an");
    expect(safeRedirectPath("/dang-ky?next=/du-an")).toBe("/du-an");
  });
});

describe("đăng ký", () => {
  const valid = {
    name: "Nguyễn Văn A",
    email: "Ky.Su@CongTy.vn",
    password: "matkhau123",
    confirmPassword: "matkhau123",
    inviteCode: "TKD-ABCD-EFGH",
  };

  it("chấp nhận dữ liệu hợp lệ và chuẩn hóa email", () => {
    const parsed = registerSchema.parse(valid);
    expect(parsed.email).toBe("ky.su@congty.vn");
  });

  it("từ chối mật khẩu nhập lại không khớp", () => {
    const result = registerSchema.safeParse({ ...valid, confirmPassword: "khac12345" });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path).toContain("confirmPassword");
    }
  });

  it("từ chối mật khẩu yếu hoặc chỉ có chữ", () => {
    expect(registerSchema.safeParse({ ...valid, password: "12345678", confirmPassword: "12345678" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...valid, password: "abcdefgh", confirmPassword: "abcdefgh" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...valid, password: "abc123", confirmPassword: "abc123" }).success).toBe(false);
  });

  it("từ chối email sai", () => {
    expect(registerSchema.safeParse({ ...valid, email: "khong-phai-email" }).success).toBe(false);
  });
});

describe("dự án", () => {
  it("cắt khoảng trắng và nhận loại công trình hợp lệ", () => {
    const parsed = createProjectSchema.parse({
      name: "  Chung cư A  ",
      category: "apartment",
      description: "",
    });
    expect(parsed.name).toBe("Chung cư A");
  });

  it("từ chối loại công trình lạ", () => {
    const result = createProjectSchema.safeParse({
      name: "Dự án",
      category: "khach-san",
      description: "",
    });
    expect(result.success).toBe(false);
  });
});

describe("mã mời", () => {
  it("ép số lần dùng từ chuỗi form", () => {
    const parsed = createInviteSchema.parse({
      role: "engineer",
      note: "",
      maxUses: "3",
      expiresInDays: "30",
    });
    expect(parsed.maxUses).toBe(3);
    expect(parsed.expiresInDays).toBe(30);
  });

  it("từ chối số lần dùng ngoài khoảng", () => {
    expect(
      createInviteSchema.safeParse({
        role: "engineer",
        maxUses: "0",
        expiresInDays: "",
      }).success,
    ).toBe(false);
  });
});
