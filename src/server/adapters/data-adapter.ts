import type { AnalyticsEventRepository } from "@/server/ports/analytics-events";
import type { AssetRepository } from "@/server/ports/assets";
import type { DeckCollaboratorRepository } from "@/server/ports/deck-collaborators";
import type { DeckRepository } from "@/server/ports/decks";
import type { ExportRecordRepository } from "@/server/ports/export-records";
import type { GenerationJobRepository } from "@/server/ports/generation-jobs";
import type { OrganizationRepository } from "@/server/ports/organizations";
import type { ThemeRepository } from "@/server/ports/themes";
import type { UserRepository } from "@/server/ports/users";

/**
 * The persistence boundary consumed by server services.
 *
 * Adapters must implement the complete repository contract so the container
 * cannot accidentally mix persistence backends in one request.
 */
export interface DataAdapter
  extends UserRepository,
    OrganizationRepository,
    DeckRepository,
    DeckCollaboratorRepository,
    ThemeRepository,
    AssetRepository,
    GenerationJobRepository,
    ExportRecordRepository,
    AnalyticsEventRepository {}

export type DataAdapterName = "local" | "supabase";
