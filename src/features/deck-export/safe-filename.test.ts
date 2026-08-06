import { describe, expect, it } from "vitest";

import { exportFilename, safeFilenameBase } from "./safe-filename";

describe("safe export filenames", () => {
  it("removes traversal, control, and platform-reserved characters", () => {
    expect(safeFilenameBase("../../Quarterly\u0000: Review/2026")).toBe("Quarterly- Review-2026");
    expect(safeFilenameBase("CON")).toBe("_CON");
    expect(safeFilenameBase("...")).toBe("presentation");
  });

  it("uses only known export extensions", () => {
    expect(exportFilename("Board / Update", "pptx")).toBe("Board - Update.pptx");
    expect(exportFilename("Board Update", "pdf")).toBe("Board Update.pdf");
    expect(exportFilename("Board Update", "html", true)).toBe("Board Update.zip");
  });
});
