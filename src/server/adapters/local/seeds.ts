import { SEEDED_ASSETS, SEEDED_THEMES } from "./library-seeds";
import { type LocalDatabase, LocalDatabaseSchema } from "./schema";

const SEEDED_AT = "2026-01-01T00:00:00.000Z";

const seedDatabase = {
  databaseVersion: 5,
  users: [
    {
      id: "user-ada",
      email: "ada@example.test",
      name: "Ada Lovelace",
      avatarUrl: null,
      passportIssuer: "https://grok-slides.local/seed",
      passportSubject: "user-ada",
      createdAt: SEEDED_AT,
      updatedAt: SEEDED_AT,
    },
    {
      id: "user-grace",
      email: "grace@example.test",
      name: "Grace Hopper",
      avatarUrl: null,
      passportIssuer: "https://grok-slides.local/seed",
      passportSubject: "user-grace",
      createdAt: SEEDED_AT,
      updatedAt: SEEDED_AT,
    },
  ],
  organizations: [
    {
      id: "org-analytical-engine",
      name: "Analytical Engine",
      slug: "analytical-engine",
      createdAt: SEEDED_AT,
      updatedAt: SEEDED_AT,
    },
  ],
  organizationMemberships: [
    {
      organizationId: "org-analytical-engine",
      userId: "user-ada",
      role: "owner",
      createdAt: SEEDED_AT,
    },
    {
      organizationId: "org-analytical-engine",
      userId: "user-grace",
      role: "member",
      createdAt: SEEDED_AT,
    },
  ],
  decks: [
    {
      id: "deck-sample",
      ownerId: "user-ada",
      organizationId: "org-analytical-engine",
      title: "The Analytical Engine",
      description: "A deterministic local sample deck.",
      visibility: "organization",
      themeId: "theme-editorial",
      currentRevision: 1,
      createdAt: SEEDED_AT,
      updatedAt: SEEDED_AT,
      deletedAt: null,
    },
  ],
  deckRevisions: [
    {
      id: "revision-sample-1",
      deckId: "deck-sample",
      revision: 1,
      document: {
        schemaVersion: 1,
        pages: [
          {
            id: "page-sample-cover",
            template: "cover",
            eyebrow: "A local seed",
            title: "The Analytical Engine",
            subtitle: "A machine for ideas",
            presenter: "Ada Lovelace",
            notes: "Introduce the engine as a general-purpose system.",
          },
          {
            id: "page-sample-bullets",
            template: "bullets",
            title: "A programmable foundation",
            items: [
              { text: "Operations encoded on punched cards" },
              { text: "A store for numbers and intermediate results" },
              { text: "A mill for performing calculations" },
            ],
            notes: "Connect each component to a modern computing concept.",
          },
          {
            id: "page-sample-closing",
            template: "closing",
            title: "Build the next idea",
            subtitle: "Start with a clear model.",
            notes: "",
          },
        ],
      },
      createdBy: "user-ada",
      createdAt: SEEDED_AT,
      message: "Initial sample",
    },
  ],
  deckCollaborators: [
    {
      deckId: "deck-sample",
      userId: "user-ada",
      role: "owner",
      createdAt: SEEDED_AT,
      updatedAt: SEEDED_AT,
    },
    {
      deckId: "deck-sample",
      userId: "user-grace",
      role: "editor",
      createdAt: SEEDED_AT,
      updatedAt: SEEDED_AT,
    },
  ],
  themes: [
    {
      id: "theme-editorial",
      organizationId: null,
      name: "Editorial",
      description: "Warm, high-contrast editorial defaults.",
      tokens: {
        palette: {
          bg: "#F7F5F0",
          text: "#1A1814",
          accent: "#6D4CFF",
        },
        fonts: {
          display: 'Georgia, "Times New Roman", serif',
          body: '-apple-system, BlinkMacSystemFont, "Inter", system-ui, sans-serif',
        },
        typeScale: {
          hero: 168,
          body: 36,
        },
        radius: 12,
      },
      isDefault: false,
      createdAt: SEEDED_AT,
      updatedAt: SEEDED_AT,
    },
    ...SEEDED_THEMES,
  ],
  assets: SEEDED_ASSETS,
  generationJobs: [],
  exportRecords: [],
  analyticsEvents: [],
} satisfies LocalDatabase;

export function createSeedDatabase(): LocalDatabase {
  return LocalDatabaseSchema.parse(seedDatabase);
}
