"use client";

import { createAuthClient } from "better-auth/react";
import { inferAdditionalFields } from "better-auth/client/plugins";
import type { Auth } from "@/lib/auth";

/**
 * Client Better Auth dùng cho các tương tác phía trình duyệt (giai đoạn sau).
 * Đăng nhập/đăng ký hiện đi qua server action để áp dụng mã mời và khóa đăng nhập.
 */
export const authClient = createAuthClient({
  plugins: [inferAdditionalFields<Auth>()],
});
