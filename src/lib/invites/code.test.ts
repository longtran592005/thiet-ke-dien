import { describe, expect, it } from "vitest";
import { generateInviteCode, isValidInviteCodeFormat, normalizeInviteCode } from "./code";

const CODE_PATTERN = /^TKD-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/;

describe("mã mời", () => {
  it("sinh mã đúng định dạng và độ dài", () => {
    const code = generateInviteCode();
    expect(code).toMatch(CODE_PATTERN);
    expect(code).toHaveLength(13);
  });

  it("sinh mã tất định từ byte cho trước (dễ kiểm thử)", () => {
    const bytes = Uint8Array.from([0, 0, 0, 0, 0, 0, 0, 0]);
    expect(generateInviteCode(bytes)).toBe("TKD-AAAA-AAAA");
  });

  it("chuẩn hóa chữ thường, khoảng trắng và thiếu tiền tố", () => {
    expect(normalizeInviteCode("  tkd-abcd-efgh ")).toBe("TKD-ABCD-EFGH");
    expect(normalizeInviteCode("abcd efgh")).toBe("TKD-ABCD-EFGH");
    expect(normalizeInviteCode("TKD-ABCD-EFGH")).toBe("TKD-ABCD-EFGH");
    expect(normalizeInviteCode("   ")).toBe("");
  });

  it("loại bỏ ký tự dễ nhầm trong bảng chữ", () => {
    const bytes = Uint8Array.from([10, 14, 24, 28, 33, 35, 36, 37]);
    const code = generateInviteCode(bytes);
    expect(code).not.toMatch(/[IO01]/);
  });

  it("từ chối mã sai định dạng", () => {
    expect(isValidInviteCodeFormat("TKD-ABCD-EFGH")).toBe(true);
    expect(isValidInviteCodeFormat("tkd-abcd-efgh")).toBe(true);
    expect(isValidInviteCodeFormat("TKD-ABCD")).toBe(false);
    expect(isValidInviteCodeFormat("TKD-AB1D-EFGH")).toBe(false);
    expect(isValidInviteCodeFormat("XXXX-ABCD-EFGH")).toBe(false);
  });

  it("mã ngẫu nhiên không trùng nhau", () => {
    const codes = new Set(Array.from({ length: 200 }, () => generateInviteCode()));
    expect(codes.size).toBe(200);
  });
});
