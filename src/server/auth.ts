import "server-only";

import { getServerContainer } from "@/server/container";
import type { IdentityRequestInput } from "@/server/ports/identity";
import type { CurrentActorContext } from "@/server/services/actor-context";

export function currentActor(input?: IdentityRequestInput): Promise<CurrentActorContext | null> {
  return getServerContainer().authService.currentActor(input);
}

export function requireIdentity(input?: IdentityRequestInput): Promise<CurrentActorContext> {
  return getServerContainer().authService.requireIdentity(input);
}
