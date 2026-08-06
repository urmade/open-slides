import { requireIdentity } from "@/server/auth";
import { getServerContainer } from "@/server/container";
import { apiErrorResponse, readJsonBody } from "@/server/http/api-errors";
import {
  createBlankDeckDocument,
  requireOrganizationMembership,
  summarizeDeck,
  summarizeDecks,
} from "@/server/http/deck-api";
import { CreateDeckRequestSchema } from "@/server/http/deck-schemas";

export async function GET(request: Request) {
  try {
    const actor = await requireIdentity(request);
    const container = getServerContainer();
    const decks = await container.deckService.listDecks({ actor });
    const data = await summarizeDecks(container, actor, decks);
    return Response.json({ data });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireIdentity(request);
    const body = CreateDeckRequestSchema.parse(await readJsonBody(request));
    const container = getServerContainer();
    await requireOrganizationMembership(container, actor, body.organizationId);
    if (body.themeId) {
      await container.libraryService.requireTheme(
        actor,
        body.themeId,
        body.visibility === "organization" ? body.organizationId : undefined,
      );
    }

    const result = await container.deckService.createDeck({
      actor,
      title: body.title,
      description: body.description,
      visibility: body.visibility,
      organizationId: body.organizationId,
      themeId: body.themeId,
      document: createBlankDeckDocument(body.title),
      message: "Created blank deck",
    });
    const data = await summarizeDeck(container, actor, result.deck);
    return Response.json({ data }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
