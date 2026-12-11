import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/auth/register-form";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Đăng ký" };

export default async function RegisterPage() {
  const session = await getSession();
  if (session) {
    redirect("/du-an");
  }

  return (
    <div className="card p-7 sm:p-8">
      <p className="eyebrow">Tạo tài khoản</p>
      <h1 className="mt-2 text-[28px] font-bold tracking-[-0.02em] text-ink-900">
        Tham gia không gian thiết kế
      </h1>
      <p className="mt-2 text-[14px] leading-relaxed text-ink-400">
        Cần mã mời do quản trị viên cấp. Mã mời quyết định vai trò của bạn trong hệ
        thống.
      </p>

      <RegisterForm />
    </div>
  );
}
