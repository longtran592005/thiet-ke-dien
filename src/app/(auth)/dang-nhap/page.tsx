import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/login-form";
import { getSession } from "@/lib/session";
import { safeRedirectPath } from "@/lib/validation";

export const metadata: Metadata = { title: "Đăng nhập" };

export default async function LoginPage({ searchParams }: PageProps<"/dang-nhap">) {
  const session = await getSession();
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : "";

  if (session) {
    redirect(safeRedirectPath(next));
  }

  return (
    <div className="card p-7 sm:p-8">
      <p className="eyebrow">Khu vực nội bộ</p>
      <h1 className="mt-2 text-[28px] font-bold tracking-[-0.02em] text-ink-900">
        Chào mừng trở lại
      </h1>
      <p className="mt-2 text-[14px] leading-relaxed text-ink-400">
        Đăng nhập bằng tài khoản công ty để tiếp tục thiết kế.
      </p>

      <LoginForm next={next} />

      <p className="mt-7 border-t border-ink-900/8 pt-5 text-[12px] leading-relaxed text-ink-400">
        Quên mật khẩu? Liên hệ quản trị viên để được cấp lại. Hệ thống tự khóa tạm
        thời sau 5 lần đăng nhập sai.
      </p>
    </div>
  );
}
