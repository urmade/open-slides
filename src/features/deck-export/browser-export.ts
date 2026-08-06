import type { ExportFormat } from "@/domain/entities";

import { exportFilename } from "./safe-filename";
import type { BrowserExportProgress, BrowserExportResult, TrustedSlideModule } from "./types";

export function browserSupportsExport(format: ExportFormat): boolean {
  if (
    typeof window === "undefined" ||
    typeof document === "undefined" ||
    typeof URL.createObjectURL !== "function"
  ) {
    return false;
  }
  return format !== "pdf" || typeof window.print === "function";
}

export async function runBrowserExport(input: {
  format: ExportFormat;
  slide: TrustedSlideModule;
  onProgress?: (progress: BrowserExportProgress) => void;
}): Promise<BrowserExportResult> {
  if (!browserSupportsExport(input.format)) {
    throw new Error(`This browser cannot export ${input.format.toUpperCase()} files.`);
  }
  const filename = exportFilename(input.slide.title, input.format);
  if (input.format === "pptx") {
    const { exportNativePptx } = await import("./native-pptx");
    return exportNativePptx(input.slide, { filename, onProgress: input.onProgress });
  }
  if (input.format === "pdf") {
    const { exportPdf } = await import("./pdf");
    return exportPdf(input.slide, { filename, onProgress: input.onProgress });
  }
  const { exportHtml } = await import("./html");
  return exportHtml(input.slide, { filename, onProgress: input.onProgress });
}
