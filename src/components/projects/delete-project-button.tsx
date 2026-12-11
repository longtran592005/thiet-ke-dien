"use client";

import { Trash2 } from "lucide-react";
import { deleteProjectAction } from "@/app/actions/projects";

export function DeleteProjectButton({
  projectId,
  projectName,
}: {
  projectId: string;
  projectName: string;
}) {
  return (
    <form
      action={deleteProjectAction}
      onSubmit={(event) => {
        const confirmed = window.confirm(
          `Xóa vĩnh viễn dự án “${projectName}”? Toàn bộ tầng và bản vẽ bên trong sẽ bị xóa và không thể khôi phục.`,
        );
        if (!confirmed) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="projectId" value={projectId} />
      <button
        type="submit"
        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-danger-500/25 bg-white px-3.5 text-[12.5px] font-semibold text-danger-500 transition-colors hover:bg-danger-100"
      >
        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        Xóa dự án
      </button>
    </form>
  );
}
