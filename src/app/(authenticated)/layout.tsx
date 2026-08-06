import { PassportIdentityError } from "@vercel/passport";
import { redirect } from "next/navigation";

import { ShellNavigation } from "@/components/shell-navigation";
import { AuthenticationRequiredError, InvalidIdentityError } from "@/server/services/auth-service";
import { getWorkspaceContext } from "@/server/workspace-context";

async function requireWorkspace() {
  try {
    return await getWorkspaceContext();
  } catch (error) {
    if (
      error instanceof AuthenticationRequiredError ||
      error instanceof InvalidIdentityError ||
      error instanceof PassportIdentityError
    ) {
      redirect("/access-required");
    }
    throw error;
  }
}

export default async function AuthenticatedLayout({ children }: LayoutProps<"/">) {
  const { actor, organizations } = await requireWorkspace();

  return (
    <div className="app-shell">
      <ShellNavigation
        organizations={organizations}
        user={{
          name: actor.user.name,
          email: actor.user.email,
          avatarUrl: actor.user.avatarUrl,
        }}
      />
      <main className="workspace-main">{children}</main>
    </div>
  );
}
