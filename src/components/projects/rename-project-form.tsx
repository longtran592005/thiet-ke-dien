"use client";

import { useActionState } from "react";
import { ChevronDown, PencilLine } from "lucide-react";
import { renameProjectAction } from "@/app/actions/projects";
import { Alert } from "@/components/ui/alert";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { initialFormState } from "@/lib/forms";

export function RenameProjectForm({
  projectId,
  currentName,
}: {
  projectId: string;
  currentName: string;
}) {
  const [state, formAction, pending] = useActionState(renameProjectAction, initialFormState);

  return (
    <details className="group rounded-xl border border-ink-900/8 bg-paper/50">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3.5 py-3 text-[13px] font-semibold text-ink-700 [&::-webkit-details-marker]:hidden">
        <PencilLine className="h-4 w-4 text-ink-400" aria-hidden="true" />
        Đổi tên dự án
        <ChevronDown
          className="ml-auto h-3.5 w-3.5 text-ink-400 transition-transform group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <form action={formAction} className="space-y-3 border-t border-ink-900/8 p-3.5" noValidate>
        <input type="hidden" name="projectId" value={projectId} />
        {state.status !== "idle" && state.message ? (
          <Alert tone={state.status === "success" ? "success" : "error"}>{state.message}</Alert>
        ) : null}
        <Field
          label="Tên mới"
          name="name"
          defaultValue={state.values?.name ?? currentName}
          maxLength={120}
          required
          error={state.fieldErrors?.name}
        />
        <SubmitButton pending={pending} pendingText="Đang lưu…" size="sm" variant="secondary">
          Lưu tên mới
        </SubmitButton>
      </form>
    </details>
  );
}
