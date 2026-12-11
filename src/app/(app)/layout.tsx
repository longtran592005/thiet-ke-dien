import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { requireSession } from "@/lib/session";

export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  const session = await requireSession();

  return (
    <AppShell
      user={{
        name: session.user.name ?? session.user.email,
        email: session.user.email,
        role: session.user.role ?? "viewer",
      }}
    >
      {children}
    </AppShell>
  );
}
