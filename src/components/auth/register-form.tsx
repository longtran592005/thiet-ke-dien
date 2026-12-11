"use client";

import Link from "next/link";
import { useActionState } from "react";
import { ArrowRight, KeyRound } from "lucide-react";
import { registerAction } from "@/app/actions/auth";
import { Alert } from "@/components/ui/alert";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { initialFormState } from "@/lib/forms";

export function RegisterForm() {
  const [state, formAction, pending] = useActionState(registerAction, initialFormState);

  return (
    <form action={formAction} className="mt-8 space-y-5" noValidate>
      {state.status === "error" && state.message ? (
        <Alert tone="error">{state.message}</Alert>
      ) : null}

      <Field
        label="Mã mời"
        name="inviteCode"
        placeholder="TKD-XXXX-XXXX"
        autoComplete="off"
        spellCheck={false}
        defaultValue={state.values?.inviteCode}
        required
        error={state.fieldErrors?.inviteCode}
        hint="Mã do quản trị viên cấp. Không phân biệt chữ hoa/thường."
        className="font-mono tracking-[0.08em] uppercase"
      />

      <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-300">
        <span className="h-px flex-1 bg-ink-900/10" />
        Thông tin cá nhân
        <span className="h-px flex-1 bg-ink-900/10" />
      </div>

      <Field
        label="Họ và tên"
        name="name"
        placeholder="Nguyễn Văn A"
        autoComplete="name"
        defaultValue={state.values?.name}
        required
        error={state.fieldErrors?.name}
      />

      <Field
        label="Email công ty"
        name="email"
        type="email"
        placeholder="ky.su@congty.vn"
        autoComplete="email"
        defaultValue={state.values?.email}
        required
        error={state.fieldErrors?.email}
      />

      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          label="Mật khẩu"
          name="password"
          type="password"
          placeholder="Tối thiểu 8 ký tự"
          autoComplete="new-password"
          required
          error={state.fieldErrors?.password}
        />
        <Field
          label="Nhập lại mật khẩu"
          name="confirmPassword"
          type="password"
          placeholder="Nhập lại"
          autoComplete="new-password"
          required
          error={state.fieldErrors?.confirmPassword}
        />
      </div>

      <p className="flex items-start gap-2 rounded-xl bg-ink-900/[0.035] px-3.5 py-3 text-[12.5px] leading-relaxed text-ink-400">
        <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-signal-600" aria-hidden="true" />
        Mật khẩu cần ít nhất 8 ký tự, gồm chữ cái và chữ số. Vai trò tài khoản do mã
        mời quyết định.
      </p>

      <SubmitButton
        pending={pending}
        pendingText="Đang tạo tài khoản…"
        size="lg"
        className="w-full"
      >
        Tạo tài khoản
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </SubmitButton>

      <p className="pt-1 text-center text-[13px] text-ink-400">
        Đã có tài khoản?{" "}
        <Link
          href="/dang-nhap"
          className="font-semibold text-ink-900 underline decoration-signal-500 decoration-2 underline-offset-4 hover:text-signal-600"
        >
          Đăng nhập
        </Link>
      </p>
    </form>
  );
}
