/**
 * Phân quyền theo vai trò — module thuần TypeScript, không phụ thuộc UI/DB.
 * Mọi API và server action đều phải kiểm tra quyền phía server bằng các hàm này.
 */

export const ROLES = ["admin", "engineer", "viewer"] as const;

export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Quản trị viên",
  engineer: "Kỹ sư",
  viewer: "Chỉ xem",
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  admin: "Quản lý người dùng, mã mời và toàn bộ dự án.",
  engineer: "Tạo và chỉnh sửa bản vẽ, tính toán, xuất hồ sơ.",
  viewer: "Chỉ xem bản vẽ và hồ sơ, không sửa dữ liệu.",
};

export const CAPABILITIES = [
  "project:view",
  "project:create",
  "project:edit",
  "project:delete",
  "project:export",
  "invite:manage",
  "user:manage",
] as const;

export type Capability = (typeof CAPABILITIES)[number];

const CAPABILITY_MATRIX: Record<Role, readonly Capability[]> = {
  admin: [
    "project:view",
    "project:create",
    "project:edit",
    "project:delete",
    "project:export",
    "invite:manage",
    "user:manage",
  ],
  engineer: ["project:view", "project:create", "project:edit", "project:delete", "project:export"],
  viewer: ["project:view", "project:export"],
};

/** Giá trị lạ trong DB được quy về quyền thấp nhất, không tự nâng quyền. */
export function parseRole(value: unknown): Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value)
    ? (value as Role)
    : "viewer";
}

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export function can(role: Role, capability: Capability): boolean {
  return CAPABILITY_MATRIX[role].includes(capability);
}

/** Kỹ sư chỉ được xóa dự án do mình sở hữu; quản trị viên xóa được mọi dự án. */
export function canDeleteProject(
  role: Role,
  userId: string,
  ownerId: string | null,
): boolean {
  if (role === "admin") return true;
  if (role === "engineer") return ownerId === userId;
  return false;
}

/** Chỉ chủ dự án hoặc admin được sửa bản vẽ (áp dụng cho API lưu bản vẽ Phần 1). */
export function canEditProjectDrawing(
  role: Role,
  userId: string,
  ownerId: string | null,
): boolean {
  if (role === "admin") return true;
  if (role === "engineer") return ownerId === userId;
  return false;
}

/** Chỉ chủ dự án hoặc admin được sửa thông tin/xoá dự án; viewer không được. */
export function canModifyProject(
  role: Role,
  userId: string,
  ownerId: string | null,
): boolean {
  return canEditProjectDrawing(role, userId, ownerId);
}

/** Chỉ admin được đổi vai trò của người khác; không ai tự đổi vai trò mình. */
export function canChangeUserRole(
  actorRole: Role,
  actorId: string,
  targetId: string,
): boolean {
  return actorRole === "admin" && actorId !== targetId;
}
