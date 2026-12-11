import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { requireSession } from "@/lib/session";

export const metadata = { title: "Không có quyền" };

export default async function NoPermissionPage() {
  const session = await requireSession();

  return (
    <div className="mx-auto max-w-lg py-16 text-center">
      <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl border border-danger-500/20 bg-danger-100">
        <ShieldAlert className="h-7 w-7 text-danger-500" aria-hidden="true" />
      </div>
      <h1 className="mt-5 text-[24px] font-bold tracking-[-0.02em] text-ink-900">
        Bạn không có quyền truy cập
      </h1>
      <p className="mt-2 text-[13.5px] leading-relaxed text-ink-400">
        Tài khoản <strong className="font-semibold text-ink-700">{session.user.email}</strong>{" "}
        hiện không được phép thực hiện thao tác này. Liên hệ quản trị viên nếu bạn cần
        quyền cao hơn.
      </p>
      <div className="mt-6 flex justify-center">
        <Link href="/du-an" className={buttonClass({ variant: "secondary" })}>
          Về danh sách dự án
        </Link>
      </div>
    </div>
  );
}
