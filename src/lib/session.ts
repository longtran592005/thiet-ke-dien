import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { user as userTable } from "@/lib/db/schema";
import {
  can,
  parseRole,
  type Capability,
  type Role,
} from "@/lib/rbac";

export type SessionData = NonNullable<Awaited<ReturnType<typeof auth.api.getSession>>>;

/**
 * Session được xác thực từ DB ở mỗi request (Better Auth lưu session trong
 * Postgres). `cache` chỉ gộp các lần gọi trong cùng một request.
 */
export const getSession = cache(async (): Promise<SessionData | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;

  // Tài khoản bị quản trị viên vô hiệu hoá mất quyền truy cập ngay,
  // kể cả phiên đăng nhập còn hạn (kiểm tra theo DB trong cùng request).
  try {
    const [row] = await getDb()
      .select({ disabledAt: userTable.disabledAt })
      .from(userTable)
      .where(eq(userTable.id, session.user.id))
      .limit(1);
    if (row?.disabledAt) return null;
  } catch {
    // Lỗi DB tạm thời không tự đăng xuất người dùng hợp lệ.
  }

  return session;
});

export async function requireSession(): Promise<SessionData> {
  const session = await getSession();
  if (!session) {
    redirect("/dang-nhap");
  }
  return session;
}

export type AuthorizedSession = SessionData & { role: Role };

export async function requireCapability(capability: Capability): Promise<AuthorizedSession> {
  const session = await requireSession();
  const role = parseRole(session.user.role);
  if (!can(role, capability)) {
    redirect("/khong-co-quyen");
  }
  return Object.assign(session, { role });
}

/**
 * Dùng cho route handler (API) — trả về Response 401/403 thay vì redirect.
 * Mọi API mới đều phải đi qua hàm này trước khi đọc/ghi dữ liệu.
 */
export async function guardApi(
  request: Request,
  capability: Capability,
): Promise<
  | { ok: true; session: AuthorizedSession }
  | { ok: false; response: Response }
> {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) {
    return {
      ok: false,
      response: Response.json(
        { error: "Bạn cần đăng nhập để thực hiện thao tác này." },
        { status: 401 },
      ),
    };
  }

  const role = parseRole(session.user.role);
  if (!can(role, capability)) {
    return {
      ok: false,
      response: Response.json(
        { error: "Bạn không có quyền thực hiện thao tác này." },
        { status: 403 },
      ),
    };
  }

  return { ok: true, session: Object.assign(session, { role }) };
}
