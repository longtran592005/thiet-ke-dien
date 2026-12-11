import type { Metadata } from "next";
import { asc, count, desc, eq, sql } from "drizzle-orm";
import { KeyRound, ShieldCheck, Trash2, UserRound, Users } from "lucide-react";
import { revokeInviteAction } from "@/app/actions/admin";
import { CopyButton } from "@/components/admin/copy-button";
import { CreateInviteForm } from "@/components/admin/create-invite-form";
import { UserRoleForm } from "@/components/admin/user-role-form";
import { UserSecurityActions } from "@/components/admin/user-security-actions";
import { Badge } from "@/components/ui/badge";
import { getDb } from "@/lib/db";
import { invites, loginAttempts, user } from "@/lib/db/schema";
import { formatDate, formatDateTime, initials } from "@/lib/format";
import { parseRole, ROLE_LABELS } from "@/lib/rbac";
import { requireCapability } from "@/lib/session";

export const metadata: Metadata = { title: "Quản trị" };

type InviteState = "active" | "expired" | "exhausted";

function inviteState(invite: {
  usedCount: number;
  maxUses: number;
  expiresAt: Date | null;
}): InviteState {
  if (invite.usedCount >= invite.maxUses) return "exhausted";
  if (invite.expiresAt && invite.expiresAt.getTime() <= Date.now()) return "expired";
  return "active";
}

export default async function AdminPage() {
  const session = await requireCapability("user:manage");
  const db = getDb();

  const [users, inviteRows] = await Promise.all([
    db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        disabledAt: user.disabledAt,
        createdAt: user.createdAt,
      })
      .from(user)
      .orderBy(asc(user.createdAt)),
    db
      .select({
        id: invites.id,
        code: invites.code,
        role: invites.role,
        note: invites.note,
        maxUses: invites.maxUses,
        usedCount: invites.usedCount,
        expiresAt: invites.expiresAt,
        createdAt: invites.createdAt,
        createdByName: user.name,
      })
      .from(invites)
      .leftJoin(user, eq(invites.createdBy, user.id))
      .orderBy(desc(invites.createdAt))
      .limit(100),
  ]);

  const lockedRows = await db
    .select({ email: loginAttempts.email })
    .from(loginAttempts)
    .where(sql`${loginAttempts.ip} = '*' AND ${loginAttempts.lockedUntil} > now()`);
  const lockedEmails = new Set(lockedRows.map((row) => row.email));

  const adminCount = users.filter((entry) => parseRole(entry.role) === "admin").length;
  const activeInvites = inviteRows.filter((invite) => inviteState(invite) === "active").length;
  const [{ value: totalUsers }] = await db.select({ value: count() }).from(user);
  const [usedInviteAgg] = await db
    .select({ total: sql<number>`coalesce(sum(${invites.usedCount}), 0)::int` })
    .from(invites);

  return (
    <div className="space-y-7">
      <header>
        <p className="eyebrow">Quản trị hệ thống</p>
        <h1 className="mt-1.5 text-[30px] font-bold tracking-[-0.02em] text-ink-900">
          Người dùng & mã mời
        </h1>
        <p className="mt-1 max-w-2xl text-[13.5px] leading-relaxed text-ink-400">
          Cấp quyền truy cập bằng mã mời. Chỉ quản trị viên thấy trang này; mọi thao
          tác đều được kiểm tra lại ở server.
        </p>
      </header>

      <section className="grid gap-3 sm:grid-cols-3">
        <StatCard
          icon={Users}
          label="Người dùng"
          value={totalUsers ?? users.length}
          tone="cyan"
        />
        <StatCard icon={ShieldCheck} label="Quản trị viên" value={adminCount} tone="amber" />
        <StatCard icon={KeyRound} label="Mã mời còn hiệu lực" value={activeInvites} tone="green" />
      </section>

      <div className="grid gap-5 xl:grid-cols-[360px_minmax(0,1fr)]">
        <section className="card self-start p-5">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-signal-600" aria-hidden="true" />
            <h2 className="text-[14.5px] font-bold text-ink-900">Tạo mã mời</h2>
          </div>
          <p className="mb-4 mt-1 text-[12px] leading-relaxed text-ink-400">
            Mỗi mã gắn với một vai trò và giới hạn số lần dùng. Mã được lưu dạng chữ
            thường hóa khi kiểm tra.
          </p>
          <CreateInviteForm />
        </section>

        <section className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-ink-900/8 px-5 py-4">
            <div>
              <h2 className="text-[14.5px] font-bold text-ink-900">Mã mời</h2>
              <p className="mt-0.5 text-[12px] text-ink-400">
                {inviteRows.length} mã gần nhất · {usedInviteAgg?.total ?? 0} lượt đã dùng
              </p>
            </div>
          </div>

          {inviteRows.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <KeyRound className="mx-auto h-7 w-7 text-ink-300" aria-hidden="true" />
              <p className="mt-2 text-[13px] font-semibold text-ink-700">Chưa có mã mời</p>
              <p className="mt-1 text-[12px] text-ink-400">
                Tạo mã đầu tiên ở cột bên trái để mời thành viên.
              </p>
            </div>
          ) : (
            <div className="scrollbar-thin overflow-x-auto">
              <table className="w-full min-w-[640px] text-left">
                <thead>
                  <tr>
                    <th className="table-head">Mã</th>
                    <th className="table-head">Vai trò</th>
                    <th className="table-head">Lượt dùng</th>
                    <th className="table-head">Hết hạn</th>
                    <th className="table-head">Trạng thái</th>
                    <th className="table-head text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {inviteRows.map((invite) => {
                    const state = inviteState(invite);
                    return (
                      <tr key={invite.id} className="border-b border-ink-900/6 last:border-0">
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[12px] font-semibold tracking-[0.04em] text-ink-900">
                              {invite.code}
                            </span>
                            <CopyButton value={invite.code} />
                          </div>
                          {invite.note ? (
                            <p className="mt-0.5 max-w-[220px] truncate text-[11px] text-ink-400">
                              {invite.note}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-5 py-3">
                          <Badge tone={parseRole(invite.role) === "admin" ? "amber" : "neutral"}>
                            {ROLE_LABELS[parseRole(invite.role)]}
                          </Badge>
                        </td>
                        <td className="px-5 py-3 font-mono text-[12px] text-ink-700">
                          {invite.usedCount}/{invite.maxUses}
                        </td>
                        <td className="px-5 py-3 text-[12px] text-ink-400">
                          {invite.expiresAt ? formatDate(invite.expiresAt) : "Không giới hạn"}
                        </td>
                        <td className="px-5 py-3">
                          {state === "active" ? (
                            <Badge tone="green">Còn hiệu lực</Badge>
                          ) : state === "expired" ? (
                            <Badge tone="red">Hết hạn</Badge>
                          ) : (
                            <Badge tone="neutral">Đã dùng hết</Badge>
                          )}
                        </td>
                        <td className="px-5 py-3 text-right">
                          {invite.usedCount === 0 ? (
                            <form action={revokeInviteAction} className="inline-flex">
                              <input type="hidden" name="inviteId" value={invite.id} />
                              <button
                                type="submit"
                                title="Thu hồi mã mời"
                                className="grid h-8 w-8 place-items-center rounded-lg border border-ink-900/10 bg-white text-ink-400 transition-colors hover:border-danger-500/30 hover:text-danger-500"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span className="sr-only">Thu hồi</span>
                              </button>
                            </form>
                          ) : (
                            <span className="text-[11px] text-ink-300">Giữ để đối soát</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <section className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-ink-900/8 px-5 py-4">
          <div>
            <h2 className="text-[14.5px] font-bold text-ink-900">Người dùng</h2>
            <p className="mt-0.5 text-[12px] text-ink-400">
              Đổi vai trò có hiệu lực ngay; mở khoá đăng nhập, vô hiệu hoá tài khoản
              và đặt lại mật khẩu (kèm thu hồi phiên). Không thể hạ quyền quản trị
              viên cuối cùng.
            </p>
          </div>
          <Badge tone="neutral">{users.length} tài khoản</Badge>
        </div>

        <div className="scrollbar-thin overflow-x-auto">
          <table className="w-full min-w-[880px] text-left">
            <thead>
              <tr>
                <th className="table-head">Thành viên</th>
                <th className="table-head">Ngày tham gia</th>
                <th className="table-head">Vai trò</th>
                <th className="table-head">Bảo mật tài khoản</th>
              </tr>
            </thead>
            <tbody>
              {users.map((member) => (
                <tr key={member.id} className="border-b border-ink-900/6 last:border-0">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-paper-deep text-[11px] font-bold text-ink-700">
                        {initials(member.name)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-semibold text-ink-900">
                          {member.name}
                        </p>
                        <p className="truncate text-[11.5px] text-ink-400">{member.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3 text-[12px] text-ink-400">
                    {formatDateTime(member.createdAt)}
                  </td>
                  <td className="px-5 py-3">
                    <UserRoleForm
                      userId={member.id}
                      currentRole={parseRole(member.role)}
                      isSelf={member.id === session.user.id}
                    />
                  </td>
                  <td className="px-5 py-3">
                    <div className="mb-1.5 flex flex-wrap gap-1.5">
                      {member.disabledAt ? <Badge tone="red">Đã vô hiệu hoá</Badge> : null}
                      {lockedEmails.has(member.email) ? <Badge tone="amber">Đang bị khoá đăng nhập</Badge> : null}
                    </div>
                    <UserSecurityActions
                      userId={member.id}
                      disabled={Boolean(member.disabledAt)}
                      locked={lockedEmails.has(member.email)}
                      isSelf={member.id === session.user.id}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <p className="flex items-start gap-2 text-[11.5px] leading-relaxed text-ink-400">
        <UserRound className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Tài khoản quản trị đầu tiên được tạo bằng script <code className="font-mono">npm run db:seed-admin</code>{" "}
        (xem README). Mọi API và tệp đều kiểm tra vai trò ở server.
      </p>
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: typeof Users;
  label: string;
  value: number;
  tone: "cyan" | "amber" | "green";
}) {
  const tones = {
    cyan: "bg-wire-300/20 text-wire-500",
    amber: "bg-signal-300/25 text-signal-600",
    green: "bg-leaf-100 text-leaf-500",
  } as const;

  return (
    <div className="card flex items-center gap-3 px-4 py-3.5">
      <span className={`grid h-9 w-9 place-items-center rounded-lg ${tones[tone]}`}>
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-400">
          {label}
        </p>
        <p className="font-mono text-[19px] font-semibold leading-tight text-ink-900">{value}</p>
      </div>
    </div>
  );
}
