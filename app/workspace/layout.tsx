import { Suspense } from "react";
import { WorkspaceShell } from "@/components/workspace-shell";

export default function WorkspaceLayout({ children }: LayoutProps<"/workspace">) {
  return (
    <Suspense>
      <WorkspaceShell>{children}</WorkspaceShell>
    </Suspense>
  );
}
