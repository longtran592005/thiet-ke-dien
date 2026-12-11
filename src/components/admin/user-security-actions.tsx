"use client";

import { useActionState } from "react";
import { KeyRound, LockOpen, Unlock } from "lucide-react";
import {
  resetUserPasswordAction,
  setUserDisabledAction,
  unlockLoginAction,
} from "@/app/actions/admin";
import { Alert } from "@/components/ui/alert";
import { initialFormState } from "@/lib/forms";

function ResetPasswordForm({ userId }: { userId: string }) {
  const [state, formAction, pending] = useActionState(resetUserPasswordAction, initialFormState);

  return (
    <form action={formAction} className="mt-2 flex items-center gap-1.5">
      <input type="hidden" name="userId" value={userId} />
      <input
        type="password"
        name="newPassword"
        required
        minLength={8}
        autoComplete="new-password"
        placeholder="Mật khẩu mới"
        aria-label="Mật khẩu mới"
        className="h-8 w-[132px] rounded-lg border border-ink-900/12 bg-white px-2 text-[12px] focus:border-wire-500 focus:outline-none"
      />
      <button
        type="submit"
        disabled={pending}
        title="Đặt lại mật khẩu và thu hồi mọi phiên đăng nhập"
        className="inline-flex h-8 items-center gap-1 rounded-lg border border-ink-900/12 bg-white px-2 text-[11.5px] font-semibold text-ink-700 transition-colors hover:border-ink-900/25 disabled:opacity-50"
      >
        <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
        {pending ? "Đang đặt…" : "Đặt lại mật khẩu"}
      </button>
      {state.status === "success" ? (
        <span className="text-[11px] font-medium text-[#1d6b4a]">Đã đặt lại mật khẩu</span>
      ) : null}
      {state.status === "error" ? (
        <Alert tone="error" className="px-2 py-1 text-[11px]">
          {state.fieldErrors?.newPassword ?? state.message}
        </Alert>
      ) : null}
    </form>
  );
}

export function UserSecurityActions({
  userId,
  disabled,
  locked,
  isSelf,
}: {
  userId: string;
  disabled: boolean;
  locked: boolean;
  isSelf: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <form action={unlockLoginAction}>
          <input type="hidden" name="userId" value={userId} />
          <button
            type="submit"
            disabled={!locked}
            title={locked ? "Mở khoá đăng nhập cho tài khoản này" : "Tài khoản không bị khoá"}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-ink-900/12 bg-white px-2 text-[11.5px] font-semibold text-ink-700 transition-colors hover:border-ink-900/25 disabled:opacity-40"
          >
            {locked ? (
              <Unlock className="h-3.5 w-3.5 text-danger-500" aria-hidden="true" />
            ) : (
              <LockOpen className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Mở khoá
          </button>
        </form>

        {!isSelf ? (
          <form
            action={setUserDisabledAction}
            onSubmit={(event) => {
              if (disabled) return;
              const confirmed = window.confirm(
                "Vô hiệu hoá tài khoản này và thu hồi mọi phiên đăng nhập? Người dùng sẽ không đăng nhập được cho tới khi kích hoạt lại.",
              );
              if (!confirmed) event.preventDefault();
            }}
          >
            <input type="hidden" name="userId" value={userId} />
            <input type="hidden" name="disabled" value={disabled ? "0" : "1"} />
            <button
              type="submit"
              className={
                disabled
                  ? "inline-flex h-8 items-center rounded-lg border border-leaf-500/30 bg-leaf-100 px-2 text-[11.5px] font-semibold text-[#1d6b4a]"
                  : "inline-flex h-8 items-center rounded-lg border border-danger-500/25 bg-white px-2 text-[11.5px] font-semibold text-danger-500 transition-colors hover:bg-danger-100"
              }
            >
              {disabled ? "Kích hoạt lại" : "Vô hiệu hoá"}
            </button>
          </form>
        ) : (
          <span className="text-[11px] text-ink-300">Tài khoản của bạn</span>
        )}
      </div>
      <ResetPasswordForm userId={userId} />
    </div>
  );
}
