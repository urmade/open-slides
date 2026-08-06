import { EntityIdSchema } from "@/domain/entities";
import { requireIdentity } from "@/server/auth";
import { getServerContainer } from "@/server/container";
import { apiErrorResponse } from "@/server/http/api-errors";

export async function GET(request: Request) {
  try {
    const actor = await requireIdentity(request);
    const organizationValue = new URL(request.url).searchParams.get("organizationId");
    const organizationId = organizationValue ? EntityIdSchema.parse(organizationValue) : undefined;
    const data = await getServerContainer().libraryService.listThemes({
      actor,
      organizationId,
    });
    return Response.json({ data });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
