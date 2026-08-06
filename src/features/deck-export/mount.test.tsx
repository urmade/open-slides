import { describe, expect, it } from "vitest";
import { mountSlideModule } from "./mount";
import type { TrustedSlideModule } from "./types";

describe("mountSlideModule", () => {
  it("commits trusted pages before returning frames for capture", () => {
    const slide: TrustedSlideModule = {
      title: "Mounted deck",
      design: {
        palette: { bg: "#ffffff", text: "#111111", accent: "#ff5500" },
        fonts: { display: "Arial", body: "Arial" },
        typeScale: { hero: 120, body: 32 },
        radius: 8,
      },
      notes: ["Speaker note"],
      pages: [() => <h1>Editable mounted heading</h1>],
    };

    const mounted = mountSlideModule(slide);
    try {
      expect(mounted.frames).toHaveLength(1);
      expect(mounted.frames[0]?.textContent).toContain("Editable mounted heading");
    } finally {
      mounted.dispose();
    }
  });
});
