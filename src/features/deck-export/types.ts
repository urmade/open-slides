import type { ComponentType } from "react";

import type { DesignSystemTokens } from "@/domain/design-system";
import type { ExportFormat } from "@/domain/entities";

export type TrustedSlideModule = {
  pages: ComponentType[];
  notes: (string | undefined)[];
  title: string;
  design: DesignSystemTokens;
};

export type ExportPhase = "preparing" | "processing" | "generating" | "printing" | "done";

export type BrowserExportProgress = {
  format: ExportFormat;
  phase: ExportPhase;
  current: number;
  total: number;
  percent: number;
  fallbackCount?: number;
};

export type BrowserExportResult = {
  filename: string;
  fallbackCount: number;
};

export type BrowserExportOptions = {
  filename: string;
  onProgress?: (progress: BrowserExportProgress) => void;
};
