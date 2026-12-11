import Link from "next/link";
import { Compass } from "lucide-react";
import { buttonClass } from "@/components/ui/button";

export const metadata = { title: "Không tìm thấy trang" };

export default function NotFound() {
  return (
    <main className="paper-grid flex min-h-dvh items-center justify-center bg-paper px-6">
      <div className="w-full max-w-md text-center">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl border border-ink-900/10 bg-white shadow-[var(--shadow-panel)]">
          <Compass className="h-7 w-7 text-wire-500" aria-hidden="true" />
        </div>
        <p className="mt-5 font-mono text-[12px] font-semibold tracking-[0.2em] text-ink-300">
          404
        </p>
        <h1 className="mt-1 text-[24px] font-bold tracking-[-0.02em] text-ink-900">
          Không tìm thấy trang này
        </h1>
        <p className="mt-2 text-[13.5px] leading-relaxed text-ink-400">
          Đường dẫn có thể đã bị xóa hoặc bạn không có quyền xem nội dung này.
        </p>
        <div className="mt-6 flex justify-center">
          <Link href="/du-an" className={buttonClass({ variant: "primary" })}>
            Về danh sách dự án
          </Link>
        </div>
      </div>
    </main>
  );
}
