import { requireIdentity } from "@/server/auth";
import { getServerContainer } from "@/server/container";
import { apiErrorResponse, readOptionalJsonBody } from "@/server/http/api-errors";
import { requireOrganizationMembership, summarizeDeck } from "@/server/http/deck-api";
import { DuplicateDeckRequestSchema } from "@/server/http/deck-schemas";

type DuplicateDeckRouteContext = {
  params: Promise<{ deckId: string }>;
};

export async function POST(request: Request, context: DuplicateDeckRouteContext) {
  try {
    const actor = await requireIdentity(request);
    const { deckId } = await context.params;
    const body = DuplicateDeckRequestSchema.parse(await readOptionalJsonBody(request));
    const container = getServerContainer();
    const source = await container.deckService.readDeck({ actor, deckId });
    await requireOrganizationMembership(container, actor, source.deck.organizationId);
    const result = await container.deckService.duplicateDeck({
      actor,
      deckId,
      title: body.title,
    });
    const data = await summarizeDeck(container, actor, result.deck);
    return Response.json({ data }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
