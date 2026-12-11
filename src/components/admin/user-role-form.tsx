"use client";

import { useActionState } from "react";
import { Save } from "lucide-react";
import { updateUserRoleAction } from "@/app/actions/admin";
import { Alert } from "@/components/ui/alert";
import { RoleBadge } from "@/components/ui/badge";
import { initialFormState } from "@/lib/forms";
import { ROLES, ROLE_LABELS } from "@/lib/rbac";

export function UserRoleForm({
  userId,
  currentRole,
  isSelf,
}: {
  userId: string;
  currentRole: string;
  isSelf: boolean;
}) {
  const [state, formAction, pending] = useActionState(updateUserRoleAction, initialFormState);

  if (isSelf) {
    return (
      <div className="flex items-center gap-2">
        <RoleBadge role={currentRole} />
        <span className="text-[11px] text-ink-300">Bạn</span>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-1.5">
      <input type="hidden" name="userId" value={userId} />
      <div className="flex items-center gap-1.5">
        <select
          name="role"
          defaultValue={currentRole}
          aria-label="Vai trò"
          className="h-8 rounded-lg border border-ink-900/12 bg-white px-2 text-[12px] font-medium text-ink-700 focus:border-wire-500 focus:outline-none"
        >
          {ROLES.map((role) => (
            <option key={role} value={role}>
              {ROLE_LABELS[role]}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={pending}
          title="Lưu vai trò"
          className="grid h-8 w-8 place-items-center rounded-lg border border-ink-900/12 bg-white text-ink-400 transition-colors hover:border-ink-900/20 hover:text-ink-900 disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="sr-only">Lưu vai trò</span>
        </button>
      </div>
      {state.status === "error" && state.message ? (
        <Alert tone="error" className="px-2 py-1.5 text-[11px]">
          {state.message}
        </Alert>
      ) : null}
      {state.status === "success" && state.message ? (
        <p className="text-[11px] font-medium text-[#1d6b4a]">{state.message}</p>
      ) : null}
    </form>
  );
}
