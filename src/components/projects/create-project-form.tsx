"use client";

import { useActionState } from "react";
import { ChevronDown, FolderPlus, Plus } from "lucide-react";
import { createProjectAction } from "@/app/actions/projects";
import { Alert } from "@/components/ui/alert";
import { Field, SelectField, TextareaField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { initialFormState } from "@/lib/forms";
import { PROJECT_CATEGORIES } from "@/lib/projects/categories";

export function CreateProjectForm() {
  const [state, formAction, pending] = useActionState(createProjectAction, initialFormState);

  return (
    <details className="group card overflow-hidden">
      <summary className="flex cursor-pointer list-none items-center gap-3.5 px-5 py-4 transition-colors hover:bg-paper/60 [&::-webkit-details-marker]:hidden">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-dashed border-ink-900/20 bg-paper text-ink-700">
          <Plus className="h-4.5 w-4.5" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-semibold text-ink-900">Tạo dự án mới</span>
          <span className="block text-[12.5px] text-ink-400">
            Đặt tên và chọn loại công trình — có thể đổi sau.
          </span>
        </span>
        <ChevronDown
          className="h-4 w-4 text-ink-400 transition-transform group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>

      <div className="border-t border-ink-900/8 bg-paper/40 px-5 py-5">
        <form action={formAction} className="space-y-4" noValidate>
          <div className="flex items-center gap-2 text-[12px] font-semibold text-ink-400">
            <FolderPlus className="h-4 w-4" aria-hidden="true" />
            Thông tin cơ bản
          </div>

          {state.status === "error" && state.message ? (
            <Alert tone="error">{state.message}</Alert>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-[1.4fr_1fr]">
            <Field
              label="Tên dự án"
              name="name"
              placeholder="VD: Chung cư Riverside — tòa B"
              maxLength={120}
              defaultValue={state.values?.name}
              required
              error={state.fieldErrors?.name}
            />
            <SelectField
              label="Loại công trình"
              name="category"
              defaultValue={state.values?.category ?? "apartment"}
              error={state.fieldErrors?.category}
            >
              {PROJECT_CATEGORIES.map((category) => (
                <option key={category.value} value={category.value}>
                  {category.label}
                </option>
              ))}
            </SelectField>
          </div>

          <TextareaField
            label="Mô tả (không bắt buộc)"
            name="description"
            placeholder="Quy mô, địa chỉ, ghi chú cho đội thi công…"
            maxLength={500}
            defaultValue={state.values?.description}
            error={state.fieldErrors?.description}
          />

          <div className="flex items-center justify-end gap-2 pt-1">
            <SubmitButton pending={pending} pendingText="Đang tạo…" size="md">
              Tạo dự án
            </SubmitButton>
          </div>
        </form>
      </div>
    </details>
  );
}
