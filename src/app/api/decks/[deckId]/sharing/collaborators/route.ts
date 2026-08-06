import { requireIdentity } from "@/server/auth";
import { getServerContainer } from "@/server/container";
import { apiErrorResponse, readJsonBody } from "@/server/http/api-errors";
import { UpsertCollaboratorRequestSchema } from "@/server/http/sharing-schemas";

type CollaboratorsRouteContext = {
  params: Promise<{ deckId: string }>;
};

export async function PUT(request: Request, context: CollaboratorsRouteContext) {
  try {
    const actor = await requireIdentity(request);
    const { deckId } = await context.params;
    const body = UpsertCollaboratorRequestSchema.parse(await readJsonBody(request));
    const data = await getServerContainer().sharingService.setCollaboratorByEmail({
      actor,
      deckId,
      email: body.email,
      role: body.role,
    });
    return Response.json({ data });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
