"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import {
  FolderKanban,
  LayoutGrid,
  LogOut,
  PackageSearch,
  ShieldCheck,
} from "lucide-react";
import { logoutAction } from "@/app/actions/auth";
import { Brand } from "@/components/brand";
import { RoleBadge } from "@/components/ui/badge";
import { cn } from "@/lib/cn";
import { initials } from "@/lib/format";
import { parseRole, ROLE_LABELS, type Role } from "@/lib/rbac";

type NavItem = {
  href: string;
  label: string;
  icon: typeof FolderKanban;
  adminOnly?: boolean;
  soon?: boolean;
};

const NAV_ITEMS: NavItem[] = [
  { href: "/du-an", label: "Dự án", icon: FolderKanban },
  { href: "/vat-tu", label: "Vật tư & báo giá", icon: PackageSearch, soon: true },
  { href: "/quan-tri", label: "Quản trị", icon: ShieldCheck, adminOnly: true },
];

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({
  user,
  children,
}: {
  user: { name: string; email: string; role: string };
  children: ReactNode;
}) {
  const pathname = usePathname();
  const role: Role = parseRole(user.role);
  const items = NAV_ITEMS.filter((item) => !item.adminOnly || role === "admin");

  return (
    <div className="min-h-dvh bg-paper lg:grid lg:grid-cols-[272px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-white/5 bg-ink-950 lg:flex">
        <div className="px-6 pb-6 pt-7">
          <Brand inverted />
        </div>

        <div className="px-4">
          <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-ink-400/80">
            Không gian làm việc
          </p>
          <nav className="space-y-1">
            {items.map((item) => {
              const active = !item.soon && isActive(pathname, item.href);
              const Icon = item.icon;

              if (item.soon) {
                return (
                  <div
                    key={item.href}
                    className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-medium text-ink-400/70"
                    title="Sẽ hoàn thiện ở giai đoạn sau"
                  >
                    <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                    <span className="flex-1">{item.label}</span>
                    <span className="rounded-md border border-white/10 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-ink-400/80">
                      Sắp có
                    </span>
                  </div>
                );
              }

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-medium transition-colors",
                    active
                      ? "bg-white/[0.08] text-white"
                      : "text-ink-300 hover:bg-white/[0.045] hover:text-white",
                  )}
                >
                  <span
                    className={cn(
                      "absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-signal-400 transition-opacity",
                      active ? "opacity-100" : "opacity-0",
                    )}
                  />
                  <Icon
                    className={cn(
                      "h-[18px] w-[18px] transition-colors",
                      active ? "text-signal-400" : "text-ink-400 group-hover:text-ink-300",
                    )}
                    aria-hidden="true"
                  />
                  <span className="flex-1">{item.label}</span>
                  {active ? (
                    <LayoutGrid className="h-3.5 w-3.5 text-ink-400" aria-hidden="true" />
                  ) : null}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="mt-auto px-4 pb-4">
          <div className="mb-3 rounded-xl border border-white/8 bg-white/[0.03] px-3.5 py-3">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-signal-400/90">
              Lưu ý kỹ thuật
            </p>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink-400">
              Kết quả tính tải là sơ bộ. Kỹ sư xác nhận trước khi thi công.
            </p>
          </div>

          <div className="rounded-xl border border-white/8 bg-white/[0.03] p-3">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-signal-500 text-[12px] font-bold text-ink-950">
                {initials(user.name)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-white">{user.name}</p>
                <p className="truncate text-[11px] text-ink-400">{user.email}</p>
              </div>
              <form action={logoutAction}>
                <button
                  type="submit"
                  title="Đăng xuất"
                  className="grid h-8 w-8 place-items-center rounded-lg text-ink-400 transition-colors hover:bg-white/8 hover:text-white"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span className="sr-only">Đăng xuất</span>
                </button>
              </form>
            </div>
            <div className="mt-2.5 flex items-center justify-between border-t border-white/8 pt-2.5">
              <RoleBadge role={role} className="border-white/10 bg-white/5 text-ink-300" />
              <span className="text-[10px] text-ink-400/70">{ROLE_LABELS[role]}</span>
            </div>
          </div>
        </div>
      </aside>

      <div className="flex min-h-dvh flex-col">
        <header className="flex items-center justify-between border-b border-ink-900/8 bg-white/90 px-5 py-3 backdrop-blur lg:hidden">
          <Brand />
          <form action={logoutAction}>
            <button
              type="submit"
              className="rounded-lg border border-ink-900/10 px-3 py-1.5 text-[12px] font-semibold text-ink-700"
            >
              Đăng xuất
            </button>
          </form>
        </header>

        <nav className="scrollbar-thin flex gap-1 overflow-x-auto border-b border-ink-900/8 bg-white px-3 py-2 lg:hidden">
          {items.map((item) => {
            const active = !item.soon && isActive(pathname, item.href);
            if (item.soon) return null;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "whitespace-nowrap rounded-lg px-3 py-1.5 text-[12.5px] font-semibold",
                  active ? "bg-ink-900 text-white" : "text-ink-400",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <main className="flex-1 px-5 py-6 sm:px-7 lg:px-10 lg:py-9">
          <div className="mx-auto w-full max-w-[1180px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
