import { EntityIdSchema } from "@/domain/entities";
import { requireIdentity } from "@/server/auth";
import { getServerContainer } from "@/server/container";
import { apiErrorResponse } from "@/server/http/api-errors";

type CollaboratorRouteContext = {
  params: Promise<{ deckId: string; userId: string }>;
};

export async function DELETE(request: Request, context: CollaboratorRouteContext) {
  try {
    const actor = await requireIdentity(request);
    const params = await context.params;
    const deckId = EntityIdSchema.parse(params.deckId);
    const userId = EntityIdSchema.parse(params.userId);
    const removed = await getServerContainer().sharingService.removeCollaborator({
      actor,
      deckId,
      userId,
    });
    return Response.json({ data: { removed } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
