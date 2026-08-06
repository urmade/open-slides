import { z } from "zod";

import { referencedAssetIds } from "@/features/deck-editor/rendering";
import { requireIdentity } from "@/server/auth";
import { getServerContainer } from "@/server/container";
import { apiErrorResponse, InvalidRequestError, readJsonBody } from "@/server/http/api-errors";
import {
  deckDetailData,
  requireOrganizationMembership,
  summarizeDeck,
} from "@/server/http/deck-api";
import { DeleteDeckRequestSchema, UpdateDeckRequestSchema } from "@/server/http/deck-schemas";

type DeckRouteContext = {
  params: Promise<{ deckId: string }>;
};

const RevisionQuerySchema = z.coerce.number().int().positive().optional();

export async function GET(request: Request, context: DeckRouteContext) {
  try {
    const actor = await requireIdentity(request);
    const { deckId } = await context.params;
    const revision = RevisionQuerySchema.parse(
      new URL(request.url).searchParams.get("revision") ?? undefined,
    );
    const container = getServerContainer();
    const result = await container.deckService.readDeck({ actor, deckId, revision });
    const data = await deckDetailData(container, actor, result);
    await container.analyticsService.record({
      actor,
      organizationId: result.deck.organizationId ?? actor.organizationId ?? null,
      name: "deck.opened",
      properties: {
        deckId: result.deck.id,
        revision: result.revision.revision,
      },
    });
    return Response.json({ data });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PATCH(request: Request, context: DeckRouteContext) {
  try {
    const actor = await requireIdentity(request);
    const { deckId } = await context.params;
    const body = UpdateDeckRequestSchema.parse(await readJsonBody(request));
    const container = getServerContainer();
    const current = await container.deckService.readDeck({ actor, deckId });
    const nextVisibility = body.visibility ?? current.deck.visibility;
    const nextOrganizationId =
      body.organizationId === undefined ? current.deck.organizationId : body.organizationId;

    if (nextVisibility === "organization" && !nextOrganizationId) {
      throw new InvalidRequestError("Organization-visible decks require an organizationId");
    }
    const changesOrganizationBoundary =
      body.organizationId !== undefined ||
      (body.visibility === "organization" && current.deck.visibility !== "organization");
    if (changesOrganizationBoundary) {
      await requireOrganizationMembership(container, actor, nextOrganizationId);
    }
    const resourceOrganizationId =
      nextVisibility === "organization" ? nextOrganizationId : undefined;
    if (body.themeId) {
      await container.libraryService.requireTheme(actor, body.themeId, resourceOrganizationId);
    }
    if (body.document) {
      await container.libraryService.requireAssets(
        actor,
        referencedAssetIds(body.document),
        resourceOrganizationId,
      );
    }

    const result = await container.deckService.updateDeck({
      actor,
      deckId,
      expectedRevision: body.expectedRevision,
      document: body.document ?? current.revision.document,
      message: body.message ?? "Updated deck",
      metadata: {
        title: body.title,
        description: body.description,
        visibility: body.visibility,
        organizationId: body.organizationId,
        themeId: body.themeId,
      },
    });
    const data = await summarizeDeck(container, actor, result.deck);
    return Response.json({ data });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function DELETE(request: Request, context: DeckRouteContext) {
  try {
    const actor = await requireIdentity(request);
    const { deckId } = await context.params;
    const body = DeleteDeckRequestSchema.parse(await readJsonBody(request));
    const container = getServerContainer();
    const data = await container.deckService.deleteDeck({
      actor,
      deckId,
      expectedRevision: body.expectedRevision,
    });
    return Response.json({ data });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
