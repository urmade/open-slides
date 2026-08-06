import type { ExportRecord, ExportStatus } from "@/domain/entities";

export type ExportRecordPatch = {
  status: Exclude<ExportStatus, "started">;
  error: string | null;
  completedAt: string;
};

export interface ExportRecordRepository {
  createExportRecord(record: ExportRecord): Promise<ExportRecord>;
  getExportRecordById(id: string): Promise<ExportRecord | null>;
  listExportRecordsForDeck(deckId: string): Promise<ExportRecord[]>;
  updateExportRecord(id: string, patch: ExportRecordPatch): Promise<ExportRecord>;
}
