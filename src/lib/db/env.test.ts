import { describe, expect, it } from "vitest";
import { resolveDatabaseUrls } from "./env";

describe("resolveDatabaseUrls", () => {
  it("ưu tiên tên biến chuẩn DATABASE_URL / DATABASE_URL_UNPOOLED", () => {
    const resolved = resolveDatabaseUrls({
      DATABASE_URL: "postgresql://pooled-chuan",
      DATABASE_URL_UNPOOLED: "postgresql://direct-chuan",
      THIET_KE_DIEN_POSTGRES_URL: "postgresql://pooled-neon",
      THIET_KE_DIEN_POSTGRES_URL_NON_POOLING: "postgresql://direct-neon",
    });

    expect(resolved.pooled).toBe("postgresql://pooled-chuan");
    expect(resolved.direct).toBe("postgresql://direct-chuan");
  });

  it("nhận diện biến Neon integration có tiền tố project", () => {
    const resolved = resolveDatabaseUrls({
      THIET_KE_DIEN_POSTGRES_URL: "postgresql://pooled-neon",
      THIET_KE_DIEN_POSTGRES_URL_NON_POOLING: "postgresql://direct-neon",
      THIET_KE_DIEN_POSTGRES_URL_NO_SSL: "postgresql://pooled-no-ssl",
      THIET_KE_DIEN_POSTGRES_URL_NON_POOLING_NO_SSL: "postgresql://direct-no-ssl",
    });

    expect(resolved.pooled).toBe("postgresql://pooled-neon");
    expect(resolved.direct).toBe("postgresql://direct-neon");
  });

  it("dùng biến thể _NO_SSL khi không có bản có SSL", () => {
    const resolved = resolveDatabaseUrls({
      THIET_KE_DIEN_POSTGRES_URL_NO_SSL: "postgresql://pooled-no-ssl",
      THIET_KE_DIEN_POSTGRES_URL_NON_POOLING_NO_SSL: "postgresql://direct-no-ssl",
    });

    expect(resolved.pooled).toBe("postgresql://pooled-no-ssl");
    expect(resolved.direct).toBe("postgresql://direct-no-ssl");
  });

  it("ở môi trường remote thì bỏ qua giá trị localhost import nhầm", () => {
    const resolved = resolveDatabaseUrls(
      {
        DATABASE_URL: "postgresql://postgres@127.0.0.1:5433/thiet_ke_dien",
        DATABASE_URL_UNPOOLED: "postgresql://postgres@127.0.0.1:5433/thiet_ke_dien",
        THIET_KE_DIEN_POSTGRES_URL: "postgresql://pooled-neon",
        THIET_KE_DIEN_POSTGRES_URL_NON_POOLING: "postgresql://direct-neon",
      },
      true,
    );

    expect(resolved.pooled).toBe("postgresql://pooled-neon");
    expect(resolved.direct).toBe("postgresql://direct-neon");
  });

  it("local vẫn dùng được chuỗi localhost", () => {
    const resolved = resolveDatabaseUrls({
      DATABASE_URL: "postgresql://postgres@127.0.0.1:5433/thiet_ke_dien",
    });

    expect(resolved.pooled).toContain("127.0.0.1:5433");
    expect(resolved.direct).toBeUndefined();
  });

  it("không có biến nào thì trả undefined", () => {
    expect(resolveDatabaseUrls({})).toEqual({ pooled: undefined, direct: undefined });
  });
});
