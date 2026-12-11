import { describe, expect, it } from "vitest";
import {
  can,
  canChangeUserRole,
  canDeleteProject,
  canEditProjectDrawing,
  canModifyProject,
  CAPABILITIES,
  parseRole,
  ROLES,
} from "./rbac";

describe("phân quyền theo vai trò", () => {
  it("admin có toàn bộ quyền", () => {
    for (const capability of CAPABILITIES) {
      expect(can("admin", capability)).toBe(true);
    }
  });

  it("kỹ sư tạo/sửa dự án nhưng không quản lý người dùng", () => {
    expect(can("engineer", "project:create")).toBe(true);
    expect(can("engineer", "project:edit")).toBe(true);
    expect(can("engineer", "project:delete")).toBe(true);
    expect(can("engineer", "invite:manage")).toBe(false);
    expect(can("engineer", "user:manage")).toBe(false);
  });

  it("chỉ xem không được sửa dữ liệu", () => {
    expect(can("viewer", "project:view")).toBe(true);
    expect(can("viewer", "project:export")).toBe(true);
    expect(can("viewer", "project:create")).toBe(false);
    expect(can("viewer", "project:edit")).toBe(false);
    expect(can("viewer", "project:delete")).toBe(false);
  });

  it("giá trị vai trò lạ bị hạ về quyền thấp nhất", () => {
    expect(parseRole("admin")).toBe("admin");
    expect(parseRole("engineer")).toBe("engineer");
    expect(parseRole("viewer")).toBe("viewer");
    expect(parseRole("super-admin")).toBe("viewer");
    expect(parseRole(null)).toBe("viewer");
    expect(parseRole(undefined)).toBe("viewer");
    expect(parseRole(123)).toBe("viewer");
  });

  it("mọi vai trò khai báo đều có mặt trong ma trận", () => {
    for (const role of ROLES) {
      expect(can(role, "project:view")).toBe(true);
    }
  });
});

describe("quyền xóa dự án", () => {
  it("admin xóa được mọi dự án", () => {
    expect(canDeleteProject("admin", "admin-1", "owner-9")).toBe(true);
    expect(canDeleteProject("admin", "admin-1", null)).toBe(true);
  });

  it("kỹ sư chỉ xóa dự án của mình", () => {
    expect(canDeleteProject("engineer", "user-1", "user-1")).toBe(true);
    expect(canDeleteProject("engineer", "user-1", "user-2")).toBe(false);
    expect(canDeleteProject("engineer", "user-1", null)).toBe(false);
  });

  it("chỉ xem không xóa được", () => {
    expect(canDeleteProject("viewer", "user-1", "user-1")).toBe(false);
  });
});

describe("đổi vai trò người dùng", () => {
  it("admin không tự đổi vai trò của mình", () => {
    expect(canChangeUserRole("admin", "u1", "u1")).toBe(false);
    expect(canChangeUserRole("admin", "u1", "u2")).toBe(true);
  });

  it("kỹ sư và chỉ xem không đổi được vai trò", () => {
    expect(canChangeUserRole("engineer", "u1", "u2")).toBe(false);
    expect(canChangeUserRole("viewer", "u1", "u2")).toBe(false);
  });
});

describe("quyền sửa bản vẽ theo chủ dự án (Phần 1)", () => {
  it("admin sửa được bản vẽ của mọi dự án", () => {
    expect(canEditProjectDrawing("admin", "admin-1", "owner-9")).toBe(true);
    expect(canEditProjectDrawing("admin", "admin-1", null)).toBe(true);
  });

  it("kỹ sư chỉ sửa bản vẽ của mình, không sửa của đồng nghiệp", () => {
    expect(canEditProjectDrawing("engineer", "user-1", "user-1")).toBe(true);
    expect(canEditProjectDrawing("engineer", "user-1", "user-2")).toBe(false);
    expect(canEditProjectDrawing("engineer", "user-1", null)).toBe(false);
  });

  it("chỉ xem không sửa được bản vẽ kể cả của mình", () => {
    expect(canEditProjectDrawing("viewer", "user-1", "user-1")).toBe(false);
  });

  it("canModifyProject cùng quy tắc chủ/admin cho đổi tên dự án", () => {
    expect(canModifyProject("admin", "a", "owner")).toBe(true);
    expect(canModifyProject("engineer", "u1", "u1")).toBe(true);
    expect(canModifyProject("engineer", "u1", "u2")).toBe(false);
    expect(canModifyProject("viewer", "u1", "u1")).toBe(false);
  });
});
