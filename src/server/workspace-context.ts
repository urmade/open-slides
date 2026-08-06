import "server-only";

import { connection } from "next/server";
import { cache } from "react";

import type { WorkspaceOrganization } from "@/features/decks/types";
import { requireIdentity } from "@/server/auth";
import { getServerContainer } from "@/server/container";

export const getWorkspaceContext = cache(async () => {
  await connection();
  const actor = await requireIdentity();
  const organizations = await getServerContainer().storage.listOrganizationsForUser(actor.userId);

  return {
    actor,
    organizations: organizations.map(
      ({ id, name, slug }): WorkspaceOrganization => ({ id, name, slug }),
    ),
  };
});
