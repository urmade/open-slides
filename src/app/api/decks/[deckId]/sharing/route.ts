import { requireIdentity } from "@/server/auth";
import { getServerContainer } from "@/server/container";
import { apiErrorResponse, readJsonBody } from "@/server/http/api-errors";
import { UpdateSharingVisibilityRequestSchema } from "@/server/http/sharing-schemas";

type SharingRouteContext = {
  params: Promise<{ deckId: string }>;
};

export async function GET(request: Request, context: SharingRouteContext) {
  try {
    const actor = await requireIdentity(request);
    const { deckId } = await context.params;
    const data = await getServerContainer().sharingService.getState({ actor, deckId });
    return Response.json({ data });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PATCH(request: Request, context: SharingRouteContext) {
  try {
    const actor = await requireIdentity(request);
    const { deckId } = await context.params;
    const body = UpdateSharingVisibilityRequestSchema.parse(await readJsonBody(request));
    const data = await getServerContainer().sharingService.setVisibility({
      actor,
      deckId,
      visibility: body.visibility,
      organizationId: body.organizationId,
    });
    return Response.json({ data });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
