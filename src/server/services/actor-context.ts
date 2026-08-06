import type { User } from "@/domain/entities";

export type ActorContext = {
  userId: string;
  organizationId?: string;
};

export type CurrentActorContext = ActorContext & {
  user: User;
};

export function actorContextForUser(user: User): CurrentActorContext {
  return {
    userId: user.id,
    user,
  };
}
