import { requireIdentity } from "@/server/auth";
import { getServerContainer } from "@/server/container";
import { apiErrorResponse, readJsonBody } from "@/server/http/api-errors";
import { ExportTelemetryRequestSchema } from "@/server/http/export-schemas";

type ExportRouteContext = {
  params: Promise<{ deckId: string }>;
};

export async function POST(request: Request, context: ExportRouteContext) {
  try {
    const actor = await requireIdentity(request);
    const { deckId } = await context.params;
    const body = ExportTelemetryRequestSchema.parse(await readJsonBody(request));
    const service = getServerContainer().exportService;
    const data =
      body.event === "started"
        ? await service.startExport({ actor, deckId, format: body.format })
        : await service.finishExport({
            actor,
            deckId,
            exportId: body.exportId,
            outcome: body.event,
            error: body.event === "failed" ? body.error : undefined,
          });
    return Response.json({ data }, { status: body.event === "started" ? 201 : 200 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
