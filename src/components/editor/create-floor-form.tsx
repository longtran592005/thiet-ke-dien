"use client";

import { useActionState } from "react";
import { Layers } from "lucide-react";
import { createFloorAction } from "@/app/actions/floors";
import { Alert } from "@/components/ui/alert";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { initialFormState } from "@/lib/forms";

export function CreateFloorForm({ projectId }: { projectId: string }) {
  const [state, formAction, pending] = useActionState(createFloorAction, initialFormState);

  return (
    <form action={formAction} className="mt-3 space-y-3" noValidate>
      <input type="hidden" name="projectId" value={projectId} />
      <div className="flex items-center gap-2 text-[12px] font-semibold text-ink-400">
        <Layers className="h-4 w-4" aria-hidden="true" />
        Tạo tầng mới
      </div>
      {state.status === "error" && state.message ? (
        <Alert tone="error">{state.message}</Alert>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-[1fr_110px_auto] sm:items-end">
        <Field
          label="Tên tầng"
          name="name"
          placeholder="VD: Tầng 1 — căn hộ mẫu"
          defaultValue={state.values?.name}
          maxLength={80}
          required
          error={state.fieldErrors?.name}
        />
        <Field
          label="Cao độ (số tầng)"
          name="level"
          type="number"
          min={-5}
          max={200}
          defaultValue={state.values?.level ?? 1}
          required
          error={state.fieldErrors?.level}
        />
        <SubmitButton pending={pending} pendingText="Đang tạo…" size="md">
          Tạo tầng
        </SubmitButton>
      </div>
    </form>
  );
}
