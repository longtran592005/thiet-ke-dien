import { and, eq, gt, isNull, or, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { invites, signupTickets } from "@/lib/db/schema";
import { normalizeInviteCode } from "@/lib/invites/code";

const TICKET_TTL_MS = 10 * 60 * 1000;

export type ClaimedInvite = {
  id: string;
  code: string;
  role: string;
};

/**
 * Chiếm một lượt dùng mã mời bằng một câu UPDATE có điều kiện.
 * Trả về null nếu mã không tồn tại, hết hạn hoặc đã hết lượt.
 */
export async function claimInvite(rawCode: string): Promise<ClaimedInvite | null> {
  const code = normalizeInviteCode(rawCode);
  if (!code) return null;

  const now = new Date();
  const db = getDb();
  const [row] = await db
    .update(invites)
    .set({
      usedCount: sql`${invites.usedCount} + 1`,
      lastUsedAt: now,
    })
    .where(
      and(
        eq(invites.code, code),
        sql`${invites.usedCount} < ${invites.maxUses}`,
        or(isNull(invites.expiresAt), gt(invites.expiresAt, now)),
      ),
    )
    .returning({
      id: invites.id,
      code: invites.code,
      role: invites.role,
    });

  return row ?? null;
}

/** Hoàn trả lượt dùng khi bước tạo tài khoản thất bại. */
export async function releaseInvite(inviteId: string): Promise<void> {
  const db = getDb();
  await db
    .update(invites)
    .set({ usedCount: sql`greatest(${invites.usedCount} - 1, 0)` })
    .where(eq(invites.id, inviteId));
}

/**
 * Vé dùng một lần cho phép hook tạo user của Better Auth chấp nhận đăng ký.
 * Vé gắn với email + vai trò do mã mời quyết định.
 */
export async function createSignupTicket(email: string, role: string): Promise<void> {
  const db = getDb();
  const normalizedEmail = email.trim().toLowerCase();

  await db.delete(signupTickets).where(eq(signupTickets.email, normalizedEmail));
  await db.insert(signupTickets).values({
    email: normalizedEmail,
    role,
    expiresAt: new Date(Date.now() + TICKET_TTL_MS),
  });
}

export async function deleteSignupTicket(email: string): Promise<void> {
  const db = getDb();
  await db
    .delete(signupTickets)
    .where(eq(signupTickets.email, email.trim().toLowerCase()));
}

/** Dọn vé hết hạn — gọi từ trang quản trị, không cần cron. */
export async function deleteExpiredSignupTickets(): Promise<void> {
  const db = getDb();
  await db.delete(signupTickets).where(sql`${signupTickets.expiresAt} <= now()`);
}
