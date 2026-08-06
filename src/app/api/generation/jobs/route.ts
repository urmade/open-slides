import { requireIdentity } from "@/server/auth";
import { getServerContainer } from "@/server/container";
import { apiErrorResponse, readJsonBody } from "@/server/http/api-errors";
import { CreateGenerationJobRequestSchema } from "@/server/http/generation-schemas";

export async function POST(request: Request) {
  try {
    const actor = await requireIdentity(request);
    const body = CreateGenerationJobRequestSchema.parse(await readJsonBody(request));
    const result = await getServerContainer().generationService.createJob({
      actor,
      ...body,
    });
    return Response.json(
      { data: result.job },
      {
        status: result.created ? 201 : 200,
        headers: { "Idempotency-Replayed": result.created ? "false" : "true" },
      },
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}
