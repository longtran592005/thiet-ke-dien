"use client";

import Link from "next/link";
import { useActionState } from "react";
import { ArrowRight } from "lucide-react";
import { loginAction } from "@/app/actions/auth";
import { Alert } from "@/components/ui/alert";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { initialFormState } from "@/lib/forms";

export function LoginForm({ next }: { next: string }) {
  const [state, formAction, pending] = useActionState(loginAction, initialFormState);

  return (
    <form action={formAction} className="mt-8 space-y-5" noValidate>
      <input type="hidden" name="next" value={next} />

      {state.status === "error" && state.message ? (
        <Alert tone="error">{state.message}</Alert>
      ) : null}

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

      <Field
        label="Mật khẩu"
        name="password"
        type="password"
        placeholder="••••••••"
        autoComplete="current-password"
        required
        error={state.fieldErrors?.password}
      />

      <SubmitButton
        pending={pending}
        pendingText="Đang đăng nhập…"
        size="lg"
        className="w-full"
      >
        Đăng nhập
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </SubmitButton>

      <p className="pt-1 text-center text-[13px] text-ink-400">
        Chưa có tài khoản?{" "}
        <Link
          href="/dang-ky"
          className="font-semibold text-ink-900 underline decoration-signal-500 decoration-2 underline-offset-4 hover:text-signal-600"
        >
          Đăng ký bằng mã mời
        </Link>
      </p>
    </form>
  );
}
