import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/* -------------------------------------------------------------------------- */
/*  Bảng lõi của Better Auth (giữ đúng tên bảng/trường theo tài liệu 1.7.x)     */
/* -------------------------------------------------------------------------- */

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  image: text("image"),
  /** admin | engineer | viewer — xem src/lib/rbac.ts */
  role: text("role").default("engineer").notNull(),
  /** Thời điểm bị quản trị viên vô hiệu hoá; null = đang hoạt động. */
  disabledAt: timestamp("disabled_at", { withTimezone: true }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_user_id_idx").on(table.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at"),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [index("account_user_id_idx").on(table.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

/**
 * Bộ đếm rate limit của Better Auth khi cấu hình storage: "database".
 * Better Auth yêu cầu khóa duy nhất trên cột key.
 */
export const rateLimit = pgTable(
  "rate_limit",
  {
    id: text("id").primaryKey(),
    key: text("key").notNull(),
    count: integer("count").notNull(),
    lastRequest: bigint("last_request", { mode: "number" }).notNull(),
  },
  (table) => [uniqueIndex("rate_limit_key_idx").on(table.key)],
);

/* -------------------------------------------------------------------------- */
/*  Nghiệp vụ ứng dụng                                                        */
/* -------------------------------------------------------------------------- */

export const projectCategory = pgEnum("project_category", [
  "apartment",
  "factory",
  "living_house",
  "building",
  "office",
]);

/** Phiên bản dữ liệu mặt bằng — dùng cho phát hiện xung đột (optimistic lock). */
export const projects = pgTable(
  "projects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    description: text("description"),
    category: projectCategory("category").notNull().default("apartment"),
    ownerId: text("owner_id").references(() => user.id, { onDelete: "set null" }),
    /** Số phiên bản của bản vẽ; tăng mỗi lần lưu để phát hiện ghi đè. */
    version: integer("version").default(1).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("projects_owner_id_idx").on(table.ownerId),
    index("projects_updated_at_idx").on(table.updatedAt),
  ],
);

export const floors = pgTable(
  "floors",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    level: integer("level").notNull(),
    /** Dữ liệu hình học (mm) — sẽ hoàn thiện ở giai đoạn 2. */
    data: jsonb("data")
      .$type<Record<string, unknown>>()
      .default(sql`'{}'::jsonb`)
      .notNull(),
    version: integer("version").default(1).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("floors_project_id_idx").on(table.projectId)],
);

/** Mã mời đăng ký — mỗi mã cấp một vai trò và có số lần dùng giới hạn. */
export const invites = pgTable(
  "invites",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: text("code").notNull().unique(),
    role: text("role").default("engineer").notNull(),
    note: text("note"),
    maxUses: integer("max_uses").default(1).notNull(),
    usedCount: integer("used_count").default(0).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  },
  (table) => [index("invites_code_idx").on(table.code)],
);

/**
 * Vé đăng ký dùng một lần do server tạo sau khi mã mời hợp lệ.
 * Hook tạo user của Better Auth chỉ cho phép tạo tài khoản khi có vé,
 * nhờ vậy không thể gọi thẳng /api/auth/sign-up/email để bỏ qua mã mời.
 */
export const signupTickets = pgTable(
  "signup_tickets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: text("email").notNull(),
    role: text("role").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("signup_tickets_email_idx").on(table.email)],
);

/**
 * Đếm lần đăng nhập sai theo (email, ip) — khoá chính gồm hai cột.
 * Hàng tổng hợp dùng ip="*" cho theo-email và email="*" cho theo-IP.
 * Lưu trong DB (không dùng RAM server) để dùng chung giữa các instance serverless.
 */
export const loginAttempts = pgTable(
  "login_attempts",
  {
    email: text("email").notNull(),
    ip: text("ip").default("").notNull(),
    failedCount: integer("failed_count").default(0).notNull(),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    firstFailedAt: timestamp("first_failed_at", { withTimezone: true }).defaultNow().notNull(),
    lastFailedAt: timestamp("last_failed_at", { withTimezone: true }).defaultNow().notNull(),
    lastIp: text("last_ip"),
  },
  (table) => [primaryKey({ columns: [table.email, table.ip] })],
);

export type UserRow = typeof user.$inferSelect;
export type ProjectRow = typeof projects.$inferSelect;
export type FloorRow = typeof floors.$inferSelect;
export type InviteRow = typeof invites.$inferSelect;
