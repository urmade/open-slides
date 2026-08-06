import { describe, expect, it } from "vitest";

import { type DeckDocumentV1, DeckDocumentV1Schema } from "@/domain/deck-document";

import {
  changePageTemplate,
  deletePage,
  duplicatePage,
  type PageTemplate,
  reorderPage,
  replacePage,
} from "./page-operations";

const document: DeckDocumentV1 = {
  schemaVersion: 1,
  pages: [
    { id: "page-one", template: "cover", title: "First", notes: "Opening note" },
    {
      id: "page-two",
      template: "bullets",
      title: "Second",
      items: [{ text: "Point one" }, { text: "Point two", detail: "Detail" }],
      notes: "",
    },
    { id: "page-three", template: "closing", title: "Third", notes: "" },
  ],
};

describe("page operations", () => {
  it("reorders, duplicates, replaces, and deletes without mutating the source", () => {
    const reordered = reorderPage(document, 0, 2);
    expect(reordered.pages.map((page) => page.id)).toEqual(["page-two", "page-three", "page-one"]);
    expect(document.pages[0].id).toBe("page-one");

    const duplicated = duplicatePage(reordered, 1, () => "page-copy");
    expect(duplicated.pages.map((page) => page.id)).toEqual([
      "page-two",
      "page-three",
      "page-copy",
      "page-one",
    ]);
    expect(duplicated.pages[2]).toMatchObject({ title: "Third", notes: "" });

    const replacement = {
      ...duplicated.pages[2],
      template: "section" as const,
      title: "Replacement",
    };
    const replaced = replacePage(duplicated, 2, replacement);
    expect(replaced.pages[2]).toEqual(replacement);

    const deleted = deletePage(replaced, 2);
    expect(deleted.pages).toHaveLength(3);
    expect(deleted.pages.some((page) => page.id === "page-copy")).toBe(false);
    expect(DeckDocumentV1Schema.safeParse(deleted).success).toBe(true);
  });

  it("keeps at least one page", () => {
    const single: DeckDocumentV1 = {
      schemaVersion: 1,
      pages: [{ id: "only-page", template: "cover", title: "Only", notes: "" }],
    };
    expect(deletePage(single, 0)).toBe(single);
  });

  it("produces a schema-valid page for every template change", () => {
    const templates: PageTemplate[] = [
      "cover",
      "section",
      "bullets",
      "two-column",
      "cards",
      "quote",
      "image-focus",
      "closing",
    ];
    const source = document.pages[1];

    for (const template of templates) {
      const changed = changePageTemplate(source, template);
      expect(changed.template).toBe(template);
      expect(changed.id).toBe(source.id);
      expect(DeckDocumentV1Schema.safeParse({ schemaVersion: 1, pages: [changed] }).success).toBe(
        true,
      );
    }
  });
});
