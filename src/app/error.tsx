"use client";

import Link from "next/link";
import { AlertOctagon } from "lucide-react";
import { buttonClass } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-paper px-6">
      <div className="w-full max-w-md text-center">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl border border-danger-500/20 bg-danger-100">
          <AlertOctagon className="h-7 w-7 text-danger-500" aria-hidden="true" />
        </div>
        <h1 className="mt-5 text-[24px] font-bold tracking-[-0.02em] text-ink-900">
          Có lỗi xảy ra
        </h1>
        <p className="mt-2 text-[13.5px] leading-relaxed text-ink-400">
          Hệ thống không thể hoàn tất yêu cầu. Thử lại, hoặc quay về danh sách dự án.
          {error.digest ? (
            <span className="mt-1 block font-mono text-[11px] text-ink-300">
              Mã lỗi: {error.digest}
            </span>
          ) : null}
        </p>
        <div className="mt-6 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={reset}
            className={buttonClass({ variant: "primary" })}
          >
            Thử lại
          </button>
          <Link href="/du-an" className={buttonClass({ variant: "secondary" })}>
            Về dự án
          </Link>
        </div>
      </div>
    </main>
  );
}
