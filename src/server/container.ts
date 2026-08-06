import "server-only";

import { DeterministicDeckGenerator } from "@/server/adapters/local/deterministic-deck-generator";
import {
  LocalJsonDatabaseAdapter,
  type LocalJsonDatabaseOptions,
} from "@/server/adapters/local/local-json-database";
import { PassportIdentityAdapter } from "@/server/adapters/vercel/passport-identity-adapter";
import type { IdentityProvider } from "@/server/ports/identity";
import { AuthService } from "@/server/services/auth-service";
import { DeckPermissionService } from "@/server/services/deck-permission-service";
import { DeckService } from "@/server/services/deck-service";
import { ExportService } from "@/server/services/export-service";
import { GenerationService } from "@/server/services/generation-service";
import { LibraryService } from "@/server/services/library-service";

export type ServerContainer = {
  storage: LocalJsonDatabaseAdapter;
  authService: AuthService;
  deckPermissionService: DeckPermissionService;
  deckService: DeckService;
  exportService: ExportService;
  generationService: GenerationService;
  libraryService: LibraryService;
};

export type ServerContainerOptions = {
  localDatabase?: LocalJsonDatabaseOptions;
  identityProvider?: IdentityProvider;
};

export function createServerContainer(options: ServerContainerOptions = {}): ServerContainer {
  const adapterName = process.env.DATA_ADAPTER ?? "local";
  if (adapterName !== "local") {
    throw new Error(`Unsupported DATA_ADAPTER: ${adapterName}`);
  }

  const storage = new LocalJsonDatabaseAdapter(options.localDatabase);
  const identityProvider = options.identityProvider ?? new PassportIdentityAdapter();
  const deckPermissionService = new DeckPermissionService({
    collaborators: storage,
    organizations: storage,
  });
  const libraryService = new LibraryService({
    assets: storage,
    organizations: storage,
    themes: storage,
  });

  const deckService = new DeckService(
    {
      collaborators: storage,
      decks: storage,
    },
    deckPermissionService,
  );

  return {
    storage,
    authService: new AuthService({
      identities: identityProvider,
      users: storage,
    }),
    deckPermissionService,
    deckService,
    exportService: new ExportService(
      {
        decks: storage,
        exports: storage,
      },
      deckPermissionService,
    ),
    generationService: new GenerationService({
      deckGenerator: new DeterministicDeckGenerator(),
      decks: deckService,
      jobs: storage,
      library: libraryService,
    }),
    libraryService,
  };
}

let serverContainer: ServerContainer | undefined;

export function getServerContainer(): ServerContainer {
  serverContainer ??= createServerContainer();
  return serverContainer;
}
