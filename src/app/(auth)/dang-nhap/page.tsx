import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { demoAdminLoginAction } from "@/app/actions/auth";
import { LoginForm } from "@/components/auth/login-form";
import { buttonClass } from "@/components/ui/button";
import { isDemoLoginEnabled } from "@/lib/auth/demo-admin";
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

  const demoEnabled = isDemoLoginEnabled(process.env);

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

      {demoEnabled ? (
        <div className="mt-6 border-t border-ink-900/8 pt-5">
          <form action={demoAdminLoginAction}>
            <button
              type="submit"
              className={buttonClass({ variant: "dark", className: "w-full" })}
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Đăng nhập admin demo
            </button>
          </form>
          <p className="mt-3 text-center text-[11.5px] leading-relaxed text-ink-400">
            Chỉ dùng cho môi trường học tập: bấm một lần là vào thẳng tài khoản
            quản trị viên demo, không cần mật khẩu.
          </p>
        </div>
      ) : null}

      <p className="mt-7 border-t border-ink-900/8 pt-5 text-[12px] leading-relaxed text-ink-400">
        Quên mật khẩu? Liên hệ quản trị viên để được cấp lại. Hệ thống tự khóa tạm
        thời sau 5 lần đăng nhập sai.
      </p>
    </div>
  );
}
