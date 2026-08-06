import { describe, expect, it } from "vitest";

import type { DeckRevision, User } from "@/domain/entities";

import { fromSupabaseRow, SUPABASE_QUERY_MAP, toSupabaseRow } from "./query-mapping";

const timestamp = "2026-08-06T20:00:00.000Z";

describe("Supabase query mapping groundwork", () => {
  it("maps profile rows to the domain without auth secrets", () => {
    const user: User = {
      id: "user-test",
      email: "person@example.test",
      name: "Test Person",
      avatarUrl: null,
      passportIssuer: "https://passport.example.test",
      passportSubject: "subject-123",
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    const row = toSupabaseRow.profiles(user);

    expect(row).toEqual({
      id: "user-test",
      email: "person@example.test",
      name: "Test Person",
      avatar_url: null,
      passport_issuer: "https://passport.example.test",
      passport_subject: "subject-123",
      created_at: timestamp,
      updated_at: timestamp,
    });
    expect(Object.keys(row)).not.toEqual(
      expect.arrayContaining(["password", "token", "session", "secret"]),
    );
    expect(fromSupabaseRow.profiles(row)).toEqual(user);
  });

  it("validates JSONB deck documents when mapping revision rows", () => {
    const revision: DeckRevision = {
      id: "revision-test-2",
      deckId: "deck-test",
      revision: 2,
      document: {
        schemaVersion: 1,
        pages: [{ id: "cover", template: "cover", title: "Mapped", notes: "" }],
      },
      createdBy: "user-test",
      createdAt: timestamp,
      message: "Mapped revision",
    };

    expect(fromSupabaseRow.deck_revisions(toSupabaseRow.deck_revisions(revision))).toEqual(
      revision,
    );
    expect(() =>
      fromSupabaseRow.deck_revisions({
        ...toSupabaseRow.deck_revisions(revision),
        document: { schemaVersion: 999, pages: [] },
      }),
    ).toThrow();
  });

  it("marks revision writes as atomic and maps every repository area", () => {
    expect(SUPABASE_QUERY_MAP.createDeck).toEqual({
      mode: "transaction",
      tables: ["decks", "deck_revisions"],
    });
    expect(SUPABASE_QUERY_MAP.appendDeckRevision.mode).toBe("transaction");
    expect(SUPABASE_QUERY_MAP.listUsersByOrganization.tables).toEqual([
      "organization_memberships",
      "profiles",
    ]);
    expect(SUPABASE_QUERY_MAP.appendAnalyticsEvent).toEqual({
      mode: "write",
      tables: ["analytics_events"],
    });
  });
});
