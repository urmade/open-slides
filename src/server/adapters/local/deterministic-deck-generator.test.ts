import { describe, expect, it } from "vitest";

import type { Theme } from "@/domain/entities";

import { DeterministicDeckGenerator } from "./deterministic-deck-generator";

const theme: Theme = {
  id: "theme-test",
  organizationId: null,
  name: "Test System",
  description: null,
  tokens: {
    palette: { bg: "#ffffff", text: "#111111", accent: "#ff5500" },
    fonts: { display: "Georgia", body: "Arial" },
    typeScale: { hero: 120, body: 32 },
    radius: 8,
  },
  isDefault: true,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const prompt = `Teams lose time when decisions disappear into disconnected documents. A shared narrative makes the next action visible.

"Clarity is the shortest path from discussion to action." — Product Operations

The proposal creates one source of truth, assigns clear owners, and measures progress every week. It keeps the review focused on outcomes instead of activity.

Start with the highest-friction workflow. Compare the current process with a structured alternative. End with one decision the audience can make today.`;

describe("DeterministicDeckGenerator", () => {
  it("creates a coherent editable template mix with the selected cover asset", async () => {
    const generator = new DeterministicDeckGenerator();
    const result = await generator.generate({
      title: "A practical operating narrative",
      prompt,
      pageCount: 8,
      theme,
      coverAssetId: "asset-cover",
    });

    expect(result.document.pages).toHaveLength(8);
    expect(result.document.pages[0]).toMatchObject({
      template: "cover",
      title: "A practical operating narrative",
      backgroundAssetId: "asset-cover",
      eyebrow: theme.name,
    });
    expect(result.document.pages.at(-1)).toMatchObject({ template: "closing" });
    expect(result.document.pages.map((page) => page.template)).toEqual(
      expect.arrayContaining(["section", "bullets", "cards", "two-column", "quote"]),
    );
  });

  it("returns identical documents for identical inputs", async () => {
    const generator = new DeterministicDeckGenerator();
    const input = {
      title: "Deterministic by design",
      prompt,
      pageCount: 6,
      theme,
    };

    await expect(generator.generate(input)).resolves.toEqual(await generator.generate(input));
  });

  it("rejects page counts outside the supported 3–12 range", async () => {
    const generator = new DeterministicDeckGenerator();

    await expect(
      generator.generate({ title: "Too short", prompt, pageCount: 2, theme }),
    ).rejects.toThrow("pageCount");
    await expect(
      generator.generate({ title: "Too long", prompt, pageCount: 13, theme }),
    ).rejects.toThrow("pageCount");
  });
});
