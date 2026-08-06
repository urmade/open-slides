import { requireIdentity } from "@/server/auth";
import { getServerContainer } from "@/server/container";
import { apiErrorResponse } from "@/server/http/api-errors";

type GenerationJobRouteContext = {
  params: Promise<{ jobId: string }>;
};

export async function GET(request: Request, context: GenerationJobRouteContext) {
  try {
    const actor = await requireIdentity(request);
    const { jobId } = await context.params;
    const data = await getServerContainer().generationService.getJob({ actor, jobId });
    return Response.json({ data });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
