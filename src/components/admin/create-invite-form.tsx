"use client";

import { useActionState } from "react";
import { KeyRound, Sparkles } from "lucide-react";
import { createInviteAction } from "@/app/actions/admin";
import { Alert } from "@/components/ui/alert";
import { SelectField, Field, TextareaField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { initialFormState } from "@/lib/forms";
import { ROLES, ROLE_DESCRIPTIONS, ROLE_LABELS } from "@/lib/rbac";

export function CreateInviteForm() {
  const [state, formAction, pending] = useActionState(createInviteAction, initialFormState);

  return (
    <div className="space-y-4">
      {state.status === "error" && state.message ? (
        <Alert tone="error">{state.message}</Alert>
      ) : null}

      {state.status === "success" && state.inviteCode ? (
        <div className="rounded-xl border border-leaf-500/25 bg-leaf-100 p-3.5">
          <p className="flex items-center gap-1.5 text-[12px] font-semibold text-[#1d6b4a]">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            {state.message}
          </p>
          <p
            data-testid="invite-code"
            className="mt-2 break-all rounded-lg border border-leaf-500/20 bg-white px-3 py-2 font-mono text-[15px] font-semibold tracking-[0.08em] text-ink-900"
          >
            {state.inviteCode}
          </p>
          <p className="mt-2 text-[11.5px] leading-relaxed text-[#2c6d51]">
            Sao chép mã này và gửi cho người cần tham gia. Mã chỉ hiển thị đầy đủ một
            lần tại đây.
          </p>
        </div>
      ) : null}

      <form action={formAction} className="space-y-4" noValidate>
        <SelectField
          label="Vai trò khi đăng ký"
          name="role"
          defaultValue="engineer"
          error={state.fieldErrors?.role}
          hint="Vai trò được gán tự động, người dùng không tự chọn được."
        >
          {ROLES.map((role) => (
            <option key={role} value={role}>
              {ROLE_LABELS[role]} — {ROLE_DESCRIPTIONS[role]}
            </option>
          ))}
        </SelectField>

        <div className="grid grid-cols-2 gap-3">
          <Field
            label="Số lần dùng"
            name="maxUses"
            type="number"
            min={1}
            max={100}
            defaultValue={1}
            error={state.fieldErrors?.maxUses}
          />
          <Field
            label="Hết hạn sau (ngày)"
            name="expiresInDays"
            type="number"
            min={1}
            max={365}
            placeholder="Không giới hạn"
            error={state.fieldErrors?.expiresInDays}
          />
        </div>

        <TextareaField
          label="Ghi chú (không bắt buộc)"
          name="note"
          rows={2}
          maxLength={200}
          placeholder="VD: Cấp cho tổ điện — công trình Riverside"
          error={state.fieldErrors?.note}
        />

        <SubmitButton pending={pending} pendingText="Đang tạo mã…" className="w-full">
          <KeyRound className="h-4 w-4" aria-hidden="true" />
          Tạo mã mời
        </SubmitButton>
      </form>
    </div>
  );
}
