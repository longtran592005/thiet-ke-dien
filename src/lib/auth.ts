import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { and, desc, eq, gt } from "drizzle-orm";
import { getDb } from "@/lib/db";
import * as schema from "@/lib/db/schema";
import { signupTickets } from "@/lib/db/schema";

const trustedOrigins = (process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

export const auth = betterAuth({
  database: drizzleAdapter(getDb(), {
    provider: "pg",
    schema,
  }),
  emailAndPassword: {
    enabled: true,
    autoSignIn: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    requireEmailVerification: false,
  },
  user: {
    additionalFields: {
      /**
       * Vai trò do server quyết định (theo mã mời). `input: false` chặn việc
       * người dùng tự gửi role khi gọi API đăng ký.
       */
      role: {
        type: "string",
        required: false,
        defaultValue: "engineer",
        input: false,
      },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
    // Không dùng cookie cache để thay đổi vai trò có hiệu lực ngay lập tức.
    cookieCache: { enabled: false },
  },
  rateLimit: {
    enabled: true,
    storage: "database",
    modelName: "rateLimit",
    window: 60,
    max: 120,
    customRules: {
      "/sign-in/email": { window: 60, max: 10 },
      "/sign-up/email": { window: 60, max: 10 },
    },
  },
  trustedOrigins,
  databaseHooks: {
    user: {
      create: {
        /**
         * Chỉ cho phép tạo tài khoản khi server đã phát "vé đăng ký" sau khi
         * kiểm tra mã mời. Nhờ vậy gọi thẳng /api/auth/sign-up/email cũng
         * không thể bỏ qua mã mời.
         */
        before: async (newUser) => {
          const email = newUser.email.trim().toLowerCase();
          const db = getDb();
          const [ticket] = await db
            .select()
            .from(signupTickets)
            .where(
              and(
                eq(signupTickets.email, email),
                gt(signupTickets.expiresAt, new Date()),
              ),
            )
            .orderBy(desc(signupTickets.createdAt))
            .limit(1);

          if (!ticket) {
            throw new APIError("FORBIDDEN", {
              message: "Đăng ký cần mã mời hợp lệ và còn hiệu lực.",
            });
          }

          await db.delete(signupTickets).where(eq(signupTickets.id, ticket.id));

          return {
            data: {
              ...newUser,
              role: ticket.role,
            },
          };
        },
      },
    },
  },
  plugins: [nextCookies()],
});

export type Auth = typeof auth;
